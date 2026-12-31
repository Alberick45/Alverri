import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FolderTree } from "./FolderTree";

type Folder = { id: number; path: string; source?: string | null; added_at: string };
type Resource = { id: number; path_or_url: string; title: string; hash: string; status: string; indexed_at: string; folder_id: number; folder_path?: string; relative_path?: string; ext?: string };
type Hit = { resource_id: number; chunk_id: number; title: string; path_or_url: string; page_or_section: string; snippet: string };
type Topic = { id: number; title: string };
type Course = { id: number; title: string; status?: string };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { headers: { "Content-Type": "application/json", ...(init?.headers || {}) }, ...init });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as any).detail || `Request failed (${res.status})`);
  return body as T;
}

const progressText = (st: any) => st.phase === "copying"
  ? `Copying into Alverri... ${st.copied} of ${st.to_copy}: ${st.current_file}`
  : st.phase === "reading" ? `Reading... ${st.scanned || 0} of ${st.total}: ${st.current_file}. You can switch tabs.`
  : "Looking through the folder...";

const names = (list: string[] = []) => list.slice(0, 5).join(", ") + (list.length > 5 ? ` and ${list.length - 5} more` : "");

const doneText = (st: any) => [
  `Done: ${st.scanned} files are in your library (${st.indexed} new or changed).`,
  st.unread?.length ? `Listed but could not be read: ${names(st.unread)}.` : "",
  st.failed?.length ? `Could not be copied: ${names(st.failed)}.` : "",
].filter(Boolean).join(" ");

export function LibraryPanel() {
  const [folders, setFolders] = useState<Folder[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [linkCourseId, setLinkCourseId] = useState<string>("");
  const [courseResources, setCourseResources] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("active");
  const [path, setPath] = useState("");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerFolder, setPickerFolder] = useState("all");
  const [pickerQuery, setPickerQuery] = useState("");
  const [pickerTypes, setPickerTypes] = useState<string[]>([]);
  const [pickerSort, setPickerSort] = useState<"name" | "folder">("folder");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [linkTopicId, setLinkTopicId] = useState<string>("");
  const searchRef = useRef<HTMLInputElement>(null);

  async function refresh() {
    const [f, r, t, c] = await Promise.all([
      api<Folder[]>("/api/library/folders"),
      api<Resource[]>(`/api/library/resources?include_hidden=${statusFilter !== "active"}`),
      api<{ topics: Topic[] }>("/api/tree"),
      api<Course[]>("/api/tree/courses?include_hidden=true"),
    ]);
    setFolders(f); setResources(r); setTopics(t.topics || []); setCourses(c || []);
    return f;
  }

  async function pollIndex(folderId: number) {
    for (let i = 0; i < 2400; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      const st = await api<any>(`/api/library/folders/${folderId}/index/status`);
      if (st.status === "running") {
        setMsg(progressText(st));
        if (i % 4 === 3) await refresh();
      } else if (st.status === "done") {
        setMsg(doneText(st));
        await refresh();
        await api("/api/tree/organise/known", { method: "POST" }).catch(() => {}); // new files of courses you have
        return;
      } else if (st.status === "error") {
        throw new Error(st.error || "Indexing failed");
      } else {
        return;
      }
    }
    throw new Error("Indexing is taking long; it is still running in background. Refresh this panel later.");
  }

  useEffect(() => {
    (async () => {
      try {
        const f = await refresh();
        for (const folder of f) {
          const st = await api<any>(`/api/library/folders/${folder.id}/index/status`).catch(() => null);
          if (st && st.status === "running") {
            setMsg(progressText(st));
            pollIndex(folder.id).catch((e: any) => setErr(e.message));
            break;
          }
        }
      } catch (e: any) { setErr(e.message); }
    })();
  }, []);

  useEffect(() => { refresh().catch(() => {}); }, [statusFilter]);

  useEffect(() => {
    function onOpen() { setPickerOpen(true); }
    window.addEventListener("alverri:open-file-picker", onOpen as EventListener);
    return () => window.removeEventListener("alverri:open-file-picker", onOpen as EventListener);
  }, []);

  useEffect(() => {
    if (!pickerOpen) return;
    const t = setTimeout(() => searchRef.current?.focus(), 50);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") setPickerOpen(false); }
    window.addEventListener("keydown", onKey);
    return () => { clearTimeout(t); document.body.style.overflow = prevOverflow; window.removeEventListener("keydown", onKey); };
  }, [pickerOpen]);

  async function pickFolder() {
    setErr(null); setMsg(null); setPicking(true);
    try {
      const r = await api<{ path: string | null; cancelled: boolean }>("/api/library/folders/pick", { method: "POST" });
      if (!r.cancelled && r.path) {
        setPath(r.path);
        setMsg("Folder selected. Click Add & index folder to copy it in.");
      }
    } catch {
      setErr("Could not open folder picker. You can still paste the path manually.");
    } finally { setPicking(false); }
  }

  async function addFolder(e: React.FormEvent) {
    e.preventDefault(); setErr(null); setMsg(null); setBusy(true);
    try {
      const f = await api<Folder>("/api/library/folders", { method: "POST", body: JSON.stringify({ path }) });
      setPath("");
      await refresh();
      await api<any>(`/api/library/folders/${f.id}/index/start`, { method: "POST" });
      setMsg("Indexing started in background. You can switch tabs.");
      await pollIndex(f.id);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  async function reindex(id: number) {
    setErr(null); setMsg(null); setBusy(true);
    try {
      await api<any>(`/api/library/folders/${id}/index/start`, { method: "POST" });
      setMsg("Reindex started in background. You can switch tabs.");
      await pollIndex(id);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  async function removeFolder(id: number, folderPath: string) {
    const ok = window.confirm(`Remove this folder from Alverri?\n\n${folderPath}\n\nIt leaves your library. Neither your originals nor the copy in Alverri's files folder is deleted.`);
    if (!ok) return;
    setErr(null); setMsg(null);
    try { await api(`/api/library/folders/${id}`, { method: "DELETE" }); setMsg("Folder removed from Alverri (disk files unchanged)."); await refresh(); }
    catch (e: any) { setErr(e.message); }
  }
  async function runSearch(e: React.FormEvent) {
    e.preventDefault(); setErr(null); setMsg(null);
    try { setHits(await api<Hit[]>(`/api/library/search?q=${encodeURIComponent(query)}`)); }
    catch (e: any) { setErr(e.message); }
  }
  async function loadCourseResources(cid: string) {
    if (!cid) { setCourseResources([]); return; }
    try { setCourseResources(await api<any[]>(`/api/library/courses/${cid}/resources`)); } catch { setCourseResources([]); }
  }
  async function linkSelected() {
    if (selectedIds.length === 0) return;
    if (!linkTopicId && !linkCourseId) { setErr("Choose a topic or a course to link."); return; }
    setErr(null); setMsg(null);
    try {
      for (const resourceId of selectedIds) {
        if (linkTopicId) await api("/api/library/links", { method: "POST", body: JSON.stringify({ topic_id: Number(linkTopicId), resource_id: resourceId }) });
        if (linkCourseId) await api("/api/library/course-links", { method: "POST", body: JSON.stringify({ course_id: Number(linkCourseId), resource_id: resourceId }) });
        if (linkCourseId) await api(`/api/tree/organise/linked?course_id=${Number(linkCourseId)}&resource_id=${resourceId}`, { method: "POST" });
      }
      setMsg(`Linked ${selectedIds.length} file${selectedIds.length === 1 ? "" : "s"}.`);
      setSelectedIds([]);
      if (linkCourseId) loadCourseResources(linkCourseId);
    } catch (e: any) { setErr(e.message); }
  }
  async function setResourceStatus(id: number, status: string) {
    if (status === "removed") {
      const ok = window.confirm("Delete this file from Alverri? This deletes Alverri's record and links only. The file on your disk will NOT be deleted. Reindex will not bring it back.");
      if (!ok) return;
    }
    setErr(null); setMsg(null);
    try {
      await api(`/api/library/resources/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      setMsg(status === "removed" ? "File deleted from Alverri (disk file unchanged)." : `File marked ${status}.`);
      await refresh(); if (linkCourseId) loadCourseResources(linkCourseId);
    } catch (e: any) { setErr(e.message); }
  }
  async function bulkStatus(status: string) {
    if (selectedIds.length === 0) return;
    if (status === "removed") {
      const ok = window.confirm(`Delete ${selectedIds.length} selected file(s) from Alverri? This deletes only Alverri records/links. Your disk files will NOT be deleted. Reindex will not bring them back.`);
      if (!ok) return;
    }
    setErr(null); setMsg(null);
    try {
      for (const id of selectedIds) await api(`/api/library/resources/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      setMsg(`${status === "removed" ? "Deleted" : "Updated"} ${selectedIds.length} file(s) in Alverri.`);
      setSelectedIds([]);
      await refresh(); if (linkCourseId) loadCourseResources(linkCourseId);
    } catch (e: any) { setErr(e.message); }
  }
  const countByFolder = useMemo(() => {
    const m = new Map<number, number>();
    for (const r of resources) m.set(r.folder_id, (m.get(r.folder_id) || 0) + 1);
    return m;
  }, [resources]);

  const visibleResources = useMemo(() => {
    let items = [...resources];
    if (pickerFolder !== "all") items = items.filter((r) => r.path_or_url.startsWith(`${pickerFolder}\\`) || r.path_or_url.startsWith(`${pickerFolder}/`));
    if (pickerTypes.length > 0) items = items.filter((r) => pickerTypes.includes((r.ext || "").toLowerCase()));
    const q = pickerQuery.trim().toLowerCase();
    if (q) items = items.filter((r) => (r.title || "").toLowerCase().includes(q) || (r.relative_path || "").toLowerCase().includes(q));
    if (pickerSort === "name") items.sort((a, b) => a.title.localeCompare(b.title));
    else items.sort((a, b) => (a.folder_path || "").localeCompare(b.folder_path || "") || (a.relative_path || a.title).localeCompare(b.relative_path || b.title));
    return items;
  }, [resources, pickerFolder, pickerTypes, pickerQuery, pickerSort]);

  const types = useMemo(() => [...new Set(resources.map((r) => r.ext || "").filter(Boolean))].sort(), [resources]);
  const openFiles = () => api("/api/library/files/open", { method: "POST" }).catch((e: any) => setErr(e.message));

  function toggleType(t: string) { setPickerTypes((prev) => prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]); }
  function toggleSelected(id: number) { setSelectedIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]); }

  return (
    <section id="library-section" className="panel reveal d4" style={{ marginTop: 24 }}>
      <div className="panel-header">
        <div>
          <h3 className="panel-title">Notes library</h3>
          <p className="panel-sub">Add a folder and Alverri copies all of it into its own files folder. It reads PDF, Word, PowerPoint, text and web pages, and lists everything else.</p>
        </div>
        <span className="tag learn">Originals untouched</span>
      </div>

      {(err || msg) && <div className={`banner ${err ? "banner-error" : "banner-ok"}`} role="status">{err || msg}</div>}

      <div className="library-grid">
        <div className="stack">
          <form className="form" onSubmit={addFolder}>
            <label className="field">
              <span>Notes folder path</span>
              <div className="path-picker-row">
                <input className="input" value={path} onChange={(e) => setPath(e.target.value)} placeholder="Choose a folder or paste a path..." />
                <button className="btn-secondary" type="button" onClick={pickFolder} disabled={picking || busy}>
                  {picking ? "Opening..." : "Choose folder"}
                </button>
              </div>
            </label>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button className="btn-primary" type="submit" disabled={busy || !path.trim()}>{busy ? "Working..." : "Add & index folder"}</button>
              <button className="btn-secondary" type="button" onClick={() => setPickerOpen(true)}>Choose files</button>
              <select className="input" style={{maxWidth:220}} value={statusFilter} onChange={(e)=>setStatusFilter(e.target.value)}>
                <option value="active">Active files</option>
                <option value="all">Include archived/done</option>
              </select>
            </div>
            <p className="empty-note">Your own folders are only read. Press Reindex to bring in files you add to them later.</p>
            <button className="btn-ghost" type="button" onClick={openFiles}>Open my files folder</button>
          </form>

          <FolderTree version={resources} busy={busy} onReindex={reindex} onRemove={removeFolder} onChange={refresh}
            onChoose={(folder) => { setPickerFolder(folder); setPickerOpen(true); }} />
        </div>

        <div className="stack">
          <form className="form" onSubmit={runSearch}>
            <label className="field">
              <span>Search your notes</span>
              <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search for a concept..." />
            </label>
            <button className="btn-secondary" type="submit" disabled={!query.trim()}>Search</button>
          </form>

          <div className="list-block">
            <div className="list-title">Results</div>
            {hits.length === 0 ? <p className="empty-note">No results yet. Try searching after indexing.</p> : hits.map((h) => (
              <div className="result-card" key={h.chunk_id}>
                <div className="result-top">
                  <span className="result-title">{h.title}</span>
                  <span className="kind-pill kind-research">{h.page_or_section || "Section"}</span>
                </div>
                <div className="result-path">{h.path_or_url}</div>
                <div className="result-snippet">{h.snippet}</div>
              </div>
            ))}
          </div>

          <div className="list-block">
            <div className="list-title">Course files</div>
            <select className="input" value={linkCourseId} onChange={(e)=>{setLinkCourseId(e.target.value); loadCourseResources(e.target.value);}}>
              <option value="">Choose a course...</option>
              {courses.map((c)=><option key={c.id} value={c.id}>{c.title} ({c.status || "active"})</option>)}
            </select>
            {linkCourseId ? (courseResources.length === 0 ? <p className="empty-note">No files linked to this course yet.</p> : courseResources.map((r:any)=>(
              <div className="row" key={r.id}><div style={{minWidth:0}}><div className="row-title">{r.title}</div><div className="row-sub">{r.status}</div></div>
                <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
                  <a className="btn-ghost" href={`/api/library/resources/${r.id}/open`} target="_blank" rel="noreferrer">Open</a>
                  <button className="btn-ghost" type="button" onClick={()=>setResourceStatus(r.id,'done')}>Done</button>
                  <button className="btn-ghost" type="button" onClick={()=>setResourceStatus(r.id,'archived')}>Archive</button>
                  <button className="btn-danger" type="button" onClick={()=>setResourceStatus(r.id,'removed')}>Delete</button>
                </div>
              </div>
            ))) : <p className="empty-note">Pick a course to see its linked files.</p>}
          </div>
        </div>
      </div>

      {pickerOpen && createPortal(
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Choose files" onMouseDown={(e) => { if (e.target === e.currentTarget) setPickerOpen(false); }}>
          <div className="modal-panel">
            <div className="modal-head">
              <div>
                <h3 className="panel-title" style={{ marginBottom: 4 }}>Choose files</h3>
                <p className="panel-sub">Search, filter, select multiple files, link them, or change file status. Disk files are never changed.</p>
              </div>
              <button className="btn-danger" type="button" onClick={() => setPickerOpen(false)}>Close</button>
            </div>

            <div className="picker-controls">
              <label className="field picker-search"><span>Search files</span>
                <input ref={searchRef} className="input" value={pickerQuery} onChange={(e) => setPickerQuery(e.target.value)} placeholder="Type part of a file name..." />
              </label>
              <label className="field"><span>Sort</span>
                <select className="input" value={pickerSort} onChange={(e) => setPickerSort(e.target.value as "name" | "folder")}>
                  <option value="folder">Folder / name</option>
                  <option value="name">Name</option>
                </select>
              </label>
            </div>

            <div className="type-chips" aria-label="File type filters">
              {types.map((t) => (
                <button key={t} type="button" className={`type-chip ${pickerTypes.includes(t) ? "active" : ""}`} onClick={() => toggleType(t)} aria-pressed={pickerTypes.includes(t)}>
                  {t.toUpperCase()}
                </button>
              ))}
              {pickerTypes.length > 0 && <button type="button" className="btn-ghost" onClick={() => setPickerTypes([])}>Clear types</button>}
            </div>

            <div className="picker-body">
              <div className="picker-folders" aria-label="Folders">
                <button type="button" className={`picker-folder ${pickerFolder === "all" ? "active" : ""}`} onClick={() => setPickerFolder("all")}>
                  <span>All folders</span><span className="picker-count">{resources.length}</span>
                </button>
                {folders.map((f) => (
                  <button key={f.id} type="button" className={`picker-folder ${pickerFolder === f.path ? "active" : ""}`} onClick={() => setPickerFolder(f.path)}>
                    <span style={{ wordBreak: "break-all", textAlign: "left" }}>{f.source || f.path}</span>
                    <span className="picker-count">{countByFolder.get(f.id) || 0}</span>
                  </button>
                ))}
              </div>

              <div className="picker-files">
                <div className="picker-files-head">
                  <span>{visibleResources.length} files</span>
                  <span>{selectedIds.length} selected</span>
                </div>
                <div style={{display:'flex',gap:8,flexWrap:'wrap',marginBottom:10}}>
                  <button className="btn-ghost" type="button" disabled={selectedIds.length===0} onClick={()=>bulkStatus('archived')}>Archive selected</button>
                  <button className="btn-ghost" type="button" disabled={selectedIds.length===0} onClick={()=>bulkStatus('done')}>Done selected</button>
                  <button className="btn-danger" type="button" disabled={selectedIds.length===0} onClick={()=>bulkStatus('removed')}>Delete selected</button>
                </div>
                <div className="picker-file-list">
                  {visibleResources.length === 0 ? <p className="empty-note">No files match this filter.</p> : visibleResources.map((r) => {
                    const checked = selectedIds.includes(r.id);
                    return (
                      <label key={r.id} className={`picker-file ${checked ? "selected" : ""}`}>
                        <input type="checkbox" checked={checked} onChange={() => toggleSelected(r.id)} />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="picker-file-name">{r.title} <span style={{color:'#7a6a57', fontSize:12}}>({r.status || 'active'})</span></div>
                          <div className="picker-file-path">{r.relative_path || r.path_or_url}</div>
                        </div>
                        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                          <a className="btn-ghost" href={`/api/library/resources/${r.id}/open`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>Open</a>
                          <button className="btn-ghost" type="button" onClick={(e)=>{e.preventDefault(); e.stopPropagation(); setResourceStatus(r.id,'done');}}>Done</button>
                          <button className="btn-ghost" type="button" onClick={(e)=>{e.preventDefault(); e.stopPropagation(); setResourceStatus(r.id,'archived');}}>Archive</button>
                          <button className="btn-danger" type="button" onClick={(e)=>{e.preventDefault(); e.stopPropagation(); setResourceStatus(r.id,'removed');}}>Delete</button>
                          <span className="kind-pill kind-school">{(r.ext || "file").toUpperCase()}</span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="picker-footer" style={{gap:10, flexWrap:'wrap'}}>
              <select className="input" value={linkTopicId} onChange={(e) => setLinkTopicId(e.target.value)}>
                <option value="">Choose a topic to link...</option>
                {topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
              </select>
              <select className="input" value={linkCourseId} onChange={(e) => { setLinkCourseId(e.target.value); loadCourseResources(e.target.value); }}>
                <option value="">Choose a course to link...</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.title} ({c.status || 'active'})</option>)}
              </select>
              <button className="btn-primary" type="button" onClick={linkSelected} disabled={(!linkTopicId && !linkCourseId) || selectedIds.length === 0}>Link selected ({selectedIds.length})</button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </section>
  );
}
