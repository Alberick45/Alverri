import { useEffect, useMemo, useState } from "react";

type Folder = { id: number; path: string; added_at: string };
type Resource = { id: number; path_or_url: string; title: string; hash: string; status: string; indexed_at: string; folder_id: number; folder_path?: string; relative_path?: string; ext?: string };
type Hit = { resource_id: number; chunk_id: number; title: string; path_or_url: string; page_or_section: string; snippet: string };
type Topic = { id: number; title: string };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { headers: { "Content-Type": "application/json", ...(init?.headers || {}) }, ...init });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as any).detail || `Request failed (${res.status})`);
  return body as T;
}

export function LibraryPanel() {
  const [folders, setFolders] = useState<Folder[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [path, setPath] = useState("");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [selectedTopic, setSelectedTopic] = useState<string>("");
  const [selectedResource, setSelectedResource] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [folderFilter, setFolderFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<string>("folder");
  const [openFolders, setOpenFolders] = useState<Record<number, boolean>>({});

  async function refresh() {
    const [f, r, t] = await Promise.all([
      api<Folder[]>("/api/library/folders"),
      api<Resource[]>("/api/library/resources"),
      api<{ topics: Topic[] }>("/api/tree"),
    ]);
    setFolders(f); setResources(r); setTopics(t.topics || []);
    setOpenFolders((prev) => {
      const next = { ...prev };
      for (const folder of f) if (next[folder.id] === undefined) next[folder.id] = true;
      return next;
    });
    return f;
  }

  async function pollIndex(folderId: number) {
    for (let i = 0; i < 600; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      const st = await api<any>(`/api/library/folders/${folderId}/index/status`);
      if (st.status === "running") {
        const current = st.current_file ? ` Current: ${st.current_file}` : "";
        setMsg(`Indexing in background... scanned ${st.scanned || 0}, indexed ${st.indexed || 0}, skipped ${st.skipped || 0}.${current}`);
      } else if (st.status === "done") {
        setMsg(`Index complete: scanned ${st.scanned}, indexed ${st.indexed}, skipped ${st.skipped}, removed ${st.removed}.`);
        await refresh();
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
            setMsg(`Indexing in background... scanned ${st.scanned || 0}, indexed ${st.indexed || 0}. You can switch tabs.`);
            pollIndex(folder.id).catch((e: any) => setErr(e.message));
            break;
          }
        }
      } catch (e: any) { setErr(e.message); }
    })();
  }, []);

  async function pickFolder() {
    setErr(null); setMsg(null); setPicking(true);
    try {
      const r = await api<{ path: string | null; cancelled: boolean }>("/api/library/folders/pick", { method: "POST" });
      if (!r.cancelled && r.path) {
        setPath(r.path);
        setMsg("Folder selected. Click Add & index folder to index it (read-only).");
      }
    } catch (e: any) {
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
  async function runSearch(e: React.FormEvent) {
    e.preventDefault(); setErr(null); setMsg(null);
    try { setHits(await api<Hit[]>(`/api/library/search?q=${encodeURIComponent(query)}`)); }
    catch (e: any) { setErr(e.message); }
  }
  async function link() {
    if (!selectedTopic || !selectedResource) return;
    setErr(null); setMsg(null);
    try {
      await api("/api/library/links", { method: "POST", body: JSON.stringify({ topic_id: Number(selectedTopic), resource_id: Number(selectedResource) }) });
      setMsg("Linked file to topic.");
    } catch (e: any) { setErr(e.message); }
  }

  const filtered = useMemo(() => {
    let items = [...resources];
    if (folderFilter !== "all") items = items.filter((r) => String(r.folder_id) === folderFilter);
    if (typeFilter !== "all") items = items.filter((r) => (r.ext || "").toLowerCase() === typeFilter);
    if (sortBy === "name") items.sort((a, b) => a.title.localeCompare(b.title));
    else if (sortBy === "recent") items.sort((a, b) => (b.indexed_at || "").localeCompare(a.indexed_at || ""));
    else items.sort((a, b) => (a.folder_path || "").localeCompare(b.folder_path || "") || (a.relative_path || a.title).localeCompare(b.relative_path || b.title));
    return items;
  }, [resources, folderFilter, typeFilter, sortBy]);

  const grouped = useMemo(() => {
    const map = new Map<number, { folder: Folder | undefined; items: Resource[] }>();
    for (const r of filtered) {
      const entry = map.get(r.folder_id) || { folder: folders.find((f) => f.id === r.folder_id), items: [] };
      entry.items.push(r);
      map.set(r.folder_id, entry);
    }
    return Array.from(map.entries()).map(([id, v]) => ({ id, ...v }));
  }, [filtered, folders]);

  const extOptions = Array.from(new Set(resources.map((r) => (r.ext || "").toLowerCase()).filter(Boolean))).sort();

  return (
    <section className="panel reveal d4" style={{ marginTop: 24 }}>
      <div className="panel-header">
        <div>
          <h3 className="panel-title">Notes library</h3>
          <p className="panel-sub">Point Alverri at your local notes folders (read-only). Index PDF, DOCX, MD, TXT, then search and link files to topics.</p>
        </div>
        <span className="tag learn">Read-only</span>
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
            </div>
            <p className="empty-note">Alverri only reads files in folders you add. It never modifies your notes.</p>
          </form>

          <div className="list-block">
            <div className="list-title">Folders</div>
            {folders.length === 0 ? <p className="empty-note">No folders added yet.</p> : folders.map((f) => (
              <div className="row" key={f.id}>
                <div style={{ minWidth: 0 }}>
                  <div className="row-title" style={{ wordBreak: "break-all" }}>{f.path}</div>
                  <div className="row-sub">Added {new Date(f.added_at).toLocaleString()}</div>
                </div>
                <button className="btn-ghost" type="button" onClick={() => reindex(f.id)} disabled={busy}>Reindex</button>
              </div>
            ))}
          </div>

          <div className="list-block">
            <div className="list-title">Indexed files by folder</div>
            <div className="filter-row">
              <label className="field"><span>Folder</span>
                <select className="input" value={folderFilter} onChange={(e) => setFolderFilter(e.target.value)}>
                  <option value="all">All folders</option>
                  {folders.map((f) => <option key={f.id} value={String(f.id)}>{f.path}</option>)}
                </select>
              </label>
              <label className="field"><span>Type</span>
                <select className="input" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                  <option value="all">All types</option>
                  {extOptions.map((x) => <option key={x} value={x}>{x.toUpperCase()}</option>)}
                </select>
              </label>
              <label className="field"><span>Sort</span>
                <select className="input" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                  <option value="folder">Folder / name</option>
                  <option value="name">Name</option>
                  <option value="recent">Recently indexed</option>
                </select>
              </label>
            </div>

            {grouped.length === 0 ? <p className="empty-note">No indexed files yet.</p> : grouped.map((g) => (
              <div className="folder-group" key={g.id}>
                <button type="button" className="folder-group-head" onClick={() => setOpenFolders((p) => ({ ...p, [g.id]: !p[g.id] }))}>
                  <span className="folder-group-title">{g.folder?.path || "Folder"}</span>
                  <span className="folder-group-meta">{g.items.length} files {openFolders[g.id] === false ? "▸" : "▾"}</span>
                </button>
                {openFolders[g.id] !== false && (
                  <div className="folder-files">
                    {g.items.map((r) => (
                      <div className="file-row" key={r.id}>
                        <div style={{ minWidth: 0 }}>
                          <div className="row-title" style={{ wordBreak: "break-word" }}>{r.relative_path || r.title}</div>
                          <div className="row-sub">{r.title} � {(r.ext || "file").toUpperCase()}</div>
                        </div>
                        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                          <a className="btn-ghost" href={`/api/library/resources/${r.id}/open`} target="_blank" rel="noreferrer">Open</a>
                          <span className="kind-pill kind-school">{(r.ext || "file").toUpperCase()}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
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
        </div>
      </div>

      <div className="link-bar">
        <div className="list-title" style={{ marginBottom: 8 }}>Link a file to a topic</div>
        <div className="link-row">
          <select className="input" value={selectedResource} onChange={(e) => setSelectedResource(e.target.value)}>
            <option value="">Choose a file...</option>
            {resources.map((r) => <option key={r.id} value={r.id}>{r.relative_path || r.title}</option>)}
          </select>
          <select className="input" value={selectedTopic} onChange={(e) => setSelectedTopic(e.target.value)}>
            <option value="">Choose a topic...</option>
            {topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
          <button className="btn-secondary" type="button" onClick={link} disabled={!selectedResource || !selectedTopic}>Link</button>
        </div>
        <p className="empty-note">Linked files become trusted sources for that topic (used in later steps).</p>
      </div>
    </section>
  );
}
