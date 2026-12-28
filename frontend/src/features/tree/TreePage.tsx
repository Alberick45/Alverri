import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

type Course = { id: number; title: string; credits: number; status?: string };
type Topic = { id: number; title: string; kind: "school" | "personal" | "research"; course_id: number | null; course_title: string | null; course_status?: string; children_ids: number[]; parent_ids: number[] };
type Tree = { topics: Topic[]; links: { parent_id: number; child_id: number }[]; roots: Topic[] };
type Resource = { id: number; title: string; path_or_url: string; status?: string };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { headers: { "Content-Type": "application/json", ...(init?.headers || {}) }, ...init });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as any).detail || `Request failed (${res.status})`);
  return body as T;
}

type Sel = { kind: "topic"; id: number } | { kind: "course"; id: number } | null;
type NodePos = { id: number; x: number; y: number; w: number; h: number; kind: "topic" | "course" };

const STATUS_COLORS: Record<string, string> = { not_started: "#d9622b", learning: "#3940c9", solid: "#2f9e5f" };
const STATUS_LABELS: Record<string, string> = { not_started: "Not started", learning: "Learning", solid: "Solid" };

function loadLocalStatuses() {
  try { return JSON.parse(localStorage.getItem("alverri.topicStatus") || "{}") as Record<string, string>; } catch { return {}; }
}
function saveLocalStatuses(v: Record<string, string>) { localStorage.setItem("alverri.topicStatus", JSON.stringify(v)); }

export function TreePage() {
  const nav = useNavigate();
  const [tree, setTree] = useState<Tree>({ topics: [], links: [], roots: [] });
  const [allCourses, setAllCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Sel>(null);
  const [topicStatuses, setTopicStatuses] = useState<Record<string, string>>(loadLocalStatuses);
  const [topicResources, setTopicResources] = useState<Resource[]>([]);
  const [courseResources, setCourseResources] = useState<Resource[]>([]);
  const [drawer, setDrawer] = useState<null | "topic" | "link" | "course">(null);
  const [courseTitle, setCourseTitle] = useState("");
  const [courseCredits, setCourseCredits] = useState("3");
  const [topicTitle, setTopicTitle] = useState("");
  const [topicKind, setTopicKind] = useState<Topic["kind"]>("school");
  const [topicCourseId, setTopicCourseId] = useState<string>("");
  const [parentId, setParentId] = useState<string>("");
  const [childId, setChildId] = useState<string>("");

  const viewportRef = useRef<HTMLDivElement>(null);
  const [pan, setPan] = useState({ x: 20, y: 20 });
  const [zoom, setZoom] = useState(1);
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  const topicsById = useMemo(() => { const m = new Map<number, Topic>(); tree.topics.forEach((t) => m.set(t.id, t)); return m; }, [tree]);
  const coursesById = useMemo(() => { const m = new Map<number, Course>(); allCourses.forEach((c) => m.set(c.id, c)); return m; }, [allCourses]);

  async function refresh() {
    setLoading(true);
    try {
      const [t, ac] = await Promise.all([api<Tree>("/api/tree"), api<Course[]>("/api/tree/courses?include_hidden=true")]);
      setTree(t); setAllCourses(ac); setError(null);
      if (!selected && t.topics[0]) setSelected({ kind: "topic", id: t.topics[0].id });
    } catch (e: any) { setError(e.message || "Could not load tree"); }
    finally { setLoading(false); }
  }
  useEffect(() => { refresh(); }, []);

  useEffect(() => {
    function onAdd(e: Event) {
      const detail = (e as CustomEvent).detail as { kind?: string } | undefined;
      if (detail?.kind === "topic") setDrawer("topic");
      if (detail?.kind === "link") setDrawer("link");
    }
    window.addEventListener("alverri:add", onAdd as EventListener);
    return () => window.removeEventListener("alverri:add", onAdd as EventListener);
  }, []);

  useEffect(() => { if (!drawer) return; function onKey(e: KeyboardEvent) { if (e.key === "Escape") setDrawer(null); } window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [drawer]);

  useEffect(() => {
    if (selected?.kind === "topic") api<Resource[]>(`/api/library/topics/${selected.id}/resources`).then(setTopicResources).catch(() => setTopicResources([]));
    else setTopicResources([]);
    if (selected?.kind === "course") api<Resource[]>(`/api/library/courses/${selected.id}/resources`).then(setCourseResources).catch(() => setCourseResources([]));
    else if (selected?.kind === "topic") {
      const t = topicsById.get(selected.id);
      if (t?.course_id) api<Resource[]>(`/api/library/courses/${t.course_id}/resources`).then(setCourseResources).catch(() => setCourseResources([]));
      else setCourseResources([]);
    } else setCourseResources([]);
  }, [selected, topicsById]);

  const q = query.trim().toLowerCase();
  const visibleTopics = useMemo(() => tree.topics.filter((t) => (topicStatuses[String(t.id)] !== "deleted") && (!q || `${t.title} ${t.kind} ${t.course_title || ""}`.toLowerCase().includes(q))), [tree.topics, q, topicStatuses]);
  const visibleIds = useMemo(() => new Set(visibleTopics.map((t) => t.id)), [visibleTopics]);

  // layout
  const layout = useMemo(() => {
    const nodes: NodePos[] = [];
    const edges: { from: number; to: number }[] = [];
    const byId = new Map<number, Topic>();
    visibleTopics.forEach((t) => byId.set(t.id, t));
    const roots = visibleTopics.filter((t) => t.parent_ids.filter((p) => visibleIds.has(p)).length === 0);
    const levels = new Map<number, number>();
    const queue = [...roots.map((r) => r.id)];
    roots.forEach((r) => levels.set(r.id, 0));
    for (let i = 0; i < queue.length; i++) {
      const id = queue[i]; const lvl = levels.get(id) || 0; const t = byId.get(id); if (!t) continue;
      for (const cid of t.children_ids) { if (!byId.has(cid)) continue; if (!levels.has(cid)) { levels.set(cid, lvl + 1); queue.push(cid); } edges.push({ from: id, to: cid }); }
    }
    visibleTopics.forEach((t) => { if (!levels.has(t.id)) levels.set(t.id, 0); });
    const grouped = new Map<number, number[]>();
    for (const t of visibleTopics) { const lvl = levels.get(t.id) || 0; if (!grouped.has(lvl)) grouped.set(lvl, []); grouped.get(lvl)!.push(t.id); }
    for (const [lvl, ids] of grouped) {
      ids.forEach((id, idx) => { nodes.push({ id, x: 30 + lvl * 280, y: 40 + idx * 120, w: 220, h: 76, kind: "topic" }); });
    }
    return { nodes, edges };
  }, [visibleTopics, visibleIds]);

  const nodeByKey = useMemo(() => {
    const m = new Map<string, NodePos>();
    layout.nodes.forEach((n) => m.set(`topic-${n.id}`, n));
    return m;
  }, [layout]);

  function topicStatus(id: number) { return topicStatuses[String(id)] || "not_started"; }
  function setTopicStatus(id: number, status: string) {
    const next = { ...topicStatuses, [String(id)]: status }; setTopicStatuses(next); saveLocalStatuses(next);
  }

  async function addCourse(e: React.FormEvent) {
    e.preventDefault(); setError(null); setNotice(null);
    try { await api("/api/tree/courses", { method: "POST", body: JSON.stringify({ title: courseTitle, credits: Number(courseCredits) || 0 }) }); setCourseTitle(""); setCourseCredits("3"); setNotice("Course added."); setDrawer(null); await refresh(); } catch (e: any) { setError(e.message); }
  }
  async function addTopic(e: React.FormEvent) {
    e.preventDefault(); setError(null); setNotice(null);
    try { const t = await api<Topic>("/api/tree/topics", { method: "POST", body: JSON.stringify({ title: topicTitle, kind: topicKind, course_id: topicCourseId ? Number(topicCourseId) : null }) }); setTopicTitle(""); setNotice("Topic added."); setDrawer(null); await refresh(); setSelected({ kind: "topic", id: t.id }); } catch (e: any) { setError(e.message); }
  }
  async function addLink(e: React.FormEvent) {
    e.preventDefault(); setError(null); setNotice(null);
    if (!parentId || !childId) { setError("Pick a parent and a child topic."); return; }
    try { await api("/api/tree/links", { method: "POST", body: JSON.stringify({ parent_id: Number(parentId), child_id: Number(childId) }) }); setNotice("Topics linked."); setDrawer(null); await refresh(); } catch (e: any) { setError(e.message); }
  }
  async function setCourseStatus(id: number, status: string) {
    setError(null); setNotice(null);
    try { await api(`/api/tree/courses/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }); setNotice(`Course marked ${status}.`); await refresh(); } catch (e: any) { setError(e.message); }
  }

  function onWheel(e: React.WheelEvent) { if (e.ctrlKey || e.metaKey) { e.preventDefault(); setZoom((z) => Math.min(1.8, Math.max(0.5, z + (e.deltaY < 0 ? 0.08 : -0.08)))); } }
  function onPointerDown(e: React.PointerEvent) { if ((e.target as HTMLElement).closest(".map-node")) return; drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }
  function onPointerMove(e: React.PointerEvent) { if (!drag.current) return; setPan({ x: drag.current.px + (e.clientX - drag.current.x), y: drag.current.py + (e.clientY - drag.current.y) }); }
  function onPointerUp() { drag.current = null; }

  function focusNode(kind: "topic" | "course", id: number) { setSelected({ kind, id }); const n = nodeByKey.get(`${kind}-${id}`); if (n && viewportRef.current) { const r = viewportRef.current.getBoundingClientRect(); setPan({ x: r.width / 2 - (n.x + n.w / 2) * zoom, y: r.height / 2 - (n.y + n.h / 2) * zoom }); } }
  function onMapKeyDown(e: React.KeyboardEvent) {
    const key = e.key.toLowerCase();
    if (key === "+" || key === "=") { setZoom((z) => Math.min(1.8, z + 0.1)); e.preventDefault(); }
    if (key === "-" || key === "_") { setZoom((z) => Math.max(0.5, z - 0.1)); e.preventDefault(); }
    if (["arrowleft","arrowright","arrowup","arrowdown"].includes(key)) {
      const step = 30; setPan((p) => ({ x: p.x + (key === "arrowright" ? -step : key === "arrowleft" ? step : 0), y: p.y + (key === "arrowdown" ? -step : key === "arrowup" ? step : 0) })); e.preventDefault();
    }
  }

  const selectedTopic = selected?.kind === "topic" ? topicsById.get(selected.id) : null;
  const selectedCourse = selected?.kind === "course" ? coursesById.get(selected.id) : (selectedTopic?.course_id ? coursesById.get(selectedTopic.course_id) : null);
  const currentResources = selected?.kind === "course" ? courseResources : topicResources;
  const activeCourses = allCourses.filter((c) => (c.status || "active") !== "deleted" && (c.status || "active") !== "archived");

  return (
    <div className="page tree-page-redesign">
      <header className="tree-slim-header reveal">
        <div className="tree-slim-left">
          <h1 className="tree-slim-title">Knowledge tree</h1>
          <div className="tree-course-chips">
            {activeCourses.slice(0, 4).map((c) => (
              <button key={c.id} type="button" className={`course-chip ${selected?.kind === "course" && selected.id === c.id ? "active" : ""}`} onClick={() => setSelected({ kind: "course", id: c.id })}>{c.title}</button>
            ))}
            <button type="button" className="course-chip ghost" onClick={() => setDrawer("course")}>+ Course</button>
          </div>
        </div>
        <div className="tree-slim-right">
          <input className="input tree-search-slim" aria-label="Search topics" placeholder="Search topics" value={query} onChange={(e) => setQuery(e.target.value)} />
          <button type="button" className="btn-primary" onClick={() => setDrawer("topic")}>+ Add</button>
        </div>
      </header>

      {(error || notice) && <div className={`banner reveal ${error ? "banner-error" : "banner-ok"}`} role="status">{error || notice}</div>}

      <div className="map-layout reveal d1">
        <section className="map-canvas-wrap" aria-label="Topic map">
          <div className="map-canvas" ref={viewportRef} tabIndex={0} aria-label="Knowledge map. Use arrow keys to pan, plus and minus to zoom, tab to reach nodes." onWheel={onWheel} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerLeave={onPointerUp} onKeyDown={onMapKeyDown}>
            <div className="map-inner" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}>
              <svg className="map-lines" width="1400" height="900" aria-hidden="true">
                {layout.edges.filter((e) => nodeByKey.get(`topic-${e.from}`) && nodeByKey.get(`topic-${e.to}`)).map((e, i) => {
                  const a = nodeByKey.get(`topic-${e.from}`)!; const b = nodeByKey.get(`topic-${e.to}`)!;
                  const x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2; const mx = (x1 + x2) / 2;
                  return <path key={i} d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`} fill="none" stroke="#9aa2e0" strokeWidth="2" />;
                })}
              </svg>
              {layout.nodes.map((n) => {
                const t = topicsById.get(n.id); if (!t) return null;
                const st = topicStatus(n.id); const color = STATUS_COLORS[st] || STATUS_COLORS.not_started;
                const sel = selected?.kind === "topic" && selected.id === n.id;
                return (
                  <button key={`t-${n.id}`} type="button" className={`map-node ${sel ? "selected" : ""}`} style={{ left: n.x, top: n.y, width: n.w }} onClick={() => setSelected({ kind: "topic", id: n.id })} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelected({ kind: "topic", id: n.id }); } }}>
                    <span className="map-node-dot" style={{ background: color }} aria-hidden="true" />
                    <span className="map-node-body">
                      <span className="map-node-title">{t.title}</span>
                      <span className="map-node-sub">{t.course_title || t.kind}{t.children_ids.length ? ` · ${t.children_ids.length} subtopic${t.children_ids.length === 1 ? "" : "s"}` : ""}</span>
                    </span>
                  </button>
                );
              })}
              {visibleTopics.length === 0 && !loading && (
                <button type="button" className="map-node map-node-empty" style={{ left: 30, top: 40, width: 220 }} onClick={() => setDrawer("topic")}>+ Add topic</button>
              )}
            </div>
            <div className="map-legend" aria-label="Status legend">
              <span><i style={{ background: STATUS_COLORS.not_started }} />Not started</span>
              <span><i style={{ background: STATUS_COLORS.learning }} />Learning</span>
              <span><i style={{ background: STATUS_COLORS.solid }} />Solid</span>
            </div>
            <div className="map-zoom">
              <button type="button" className="btn-ghost" onClick={() => setZoom((z) => Math.min(1.8, z + 0.1))} aria-label="Zoom in">+</button>
              <button type="button" className="btn-ghost" onClick={() => setZoom((z) => Math.max(0.5, z - 0.1))} aria-label="Zoom out">-</button>
              <button type="button" className="btn-ghost" onClick={() => { setZoom(1); setPan({ x: 20, y: 20 }); }}>Reset</button>
            </div>
          </div>
        </section>

        <aside className="map-panel" aria-label="Selection panel">
          {selectedTopic ? (
            <>
              <div className="map-panel-kicker">{selectedTopic.course_title || "Topic"}</div>
              <h2 className="map-panel-title">{selectedTopic.title}</h2>
              <div className="map-panel-status">Status: {STATUS_LABELS[topicStatus(selectedTopic.id)]}</div>
              <button type="button" className="btn-primary" style={{ width: "100%" }} onClick={() => nav(`/study?topicId=${selectedTopic.id}`)}>Study this · 10 min</button>
              <div className="map-panel-section">
                <div className="map-panel-label">Files</div>
                {topicResources.length === 0 ? <div className="map-panel-row"><span>No files linked yet</span><button type="button" className="btn-ghost" onClick={() => nav("/library")}>+ Add</button></div> : topicResources.slice(0, 4).map((r) => (
                  <div key={r.id} className="map-panel-row"><span className="map-panel-file">{r.title}</span><a className="btn-ghost" href={`/api/library/resources/${r.id}/open`} target="_blank" rel="noreferrer">Open</a></div>
                ))}
              </div>
              <div className="map-panel-section">
                <div className="map-panel-label">Resources</div>
                <div className="map-panel-row"><span>{selectedTopic.course_title ? `Course: ${selectedTopic.course_title}` : "No course linked"}</span><button type="button" className="btn-ghost" onClick={() => setDrawer("link")}>Link</button></div>
              </div>
              <div className="map-panel-actions">
                <button type="button" className="btn-secondary" onClick={() => { setTopicStatus(selectedTopic.id, "solid"); setNotice("Topic marked done/solid."); }}>Done</button>
                <button type="button" className="btn-secondary" onClick={() => { setTopicStatus(selectedTopic.id, "not_started"); setNotice("Topic archived/reset."); }}>Archive</button>
                <button type="button" className="btn-danger" onClick={() => { if (window.confirm("Delete this topic from the map? This only removes it from your local view state.")) { setTopicStatus(selectedTopic.id, "deleted"); setNotice("Topic hidden from map (local)."); } }}>Delete</button>
              </div>
            </>
          ) : selectedCourse ? (
            <>
              <div className="map-panel-kicker">Course</div>
              <h2 className="map-panel-title">{selectedCourse.title}</h2>
              <div className="map-panel-status">{selectedCourse.credits} credits · {selectedCourse.status || "active"}</div>
              <button type="button" className="btn-primary" style={{ width: "100%" }} onClick={() => nav("/study")}>Study this · 10 min</button>
              <div className="map-panel-section">
                <div className="map-panel-label">Files</div>
                {courseResources.length === 0 ? <div className="map-panel-row"><span>No files linked yet</span><button type="button" className="btn-ghost" onClick={() => nav("/library")}>+ Add</button></div> : courseResources.slice(0, 4).map((r) => (
                  <div key={r.id} className="map-panel-row"><span className="map-panel-file">{r.title}</span><a className="btn-ghost" href={`/api/library/resources/${r.id}/open`} target="_blank" rel="noreferrer">Open</a></div>
                ))}
              </div>
              <div className="map-panel-actions">
                <button type="button" className="btn-secondary" onClick={() => setCourseStatus(selectedCourse.id, "done")}>Done</button>
                <button type="button" className="btn-secondary" onClick={() => setCourseStatus(selectedCourse.id, "archived")}>Archive</button>
                <button type="button" className="btn-danger" onClick={() => { if (window.confirm("Delete this course from Alverri? This removes only Alverri's record/links. Your files on disk are not deleted.")) setCourseStatus(selectedCourse.id, "deleted"); }}>Delete</button>
              </div>
            </>
          ) : (
            <div className="empty-note">Select a topic or course node.</div>
          )}
        </aside>
      </div>

      {drawer && (
        <div className="drawer-backdrop" role="dialog" aria-modal="true" aria-label="Add to tree" onMouseDown={(e) => { if (e.target === e.currentTarget) setDrawer(null); }}>
          <aside className="drawer-panel">
            <div className="drawer-head">
              <div>
                <h3 className="panel-title" style={{ marginBottom: 4 }}>{drawer === "topic" ? "Add a topic" : drawer === "link" ? "Link topics" : "Add a course"}</h3>
                <p className="panel-sub">{drawer === "topic" ? "A topic can be school, personal, or research." : drawer === "link" ? "Make one topic a child of another." : "Group topics by subject and credits."}</p>
              </div>
              <button className="btn-danger" type="button" onClick={() => setDrawer(null)}>Close</button>
            </div>
            {drawer === "course" && (<form className="form" onSubmit={addCourse}><label className="field"><span>Course title</span><input className="input" value={courseTitle} onChange={(e) => setCourseTitle(e.target.value)} required /></label><label className="field"><span>Credits</span><input className="input" type="number" min={0} step={0.5} value={courseCredits} onChange={(e) => setCourseCredits(e.target.value)} /></label><button className="btn-primary" type="submit">Add course</button></form>)}
            {drawer === "topic" && (<form className="form" onSubmit={addTopic}><label className="field"><span>Topic title</span><input className="input" value={topicTitle} onChange={(e) => setTopicTitle(e.target.value)} required /></label><div className="field-row"><label className="field"><span>Kind</span><select className="input" value={topicKind} onChange={(e) => setTopicKind(e.target.value as Topic["kind"])}><option value="school">School</option><option value="personal">Personal</option><option value="research">Research</option></select></label><label className="field"><span>Course (optional)</span><select className="input" value={topicCourseId} onChange={(e) => setTopicCourseId(e.target.value)}><option value="">No course</option>{allCourses.filter(c=>(c.status||"active")==="active").map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label></div><button className="btn-primary" type="submit">Add topic</button></form>)}
            {drawer === "link" && (<form className="form" onSubmit={addLink}><label className="field"><span>Parent topic</span><select className="input" value={parentId} onChange={(e) => setParentId(e.target.value)}><option value="">Choose parent...</option>{tree.topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></label><label className="field"><span>Child topic</span><select className="input" value={childId} onChange={(e) => setChildId(e.target.value)}><option value="">Choose child...</option>{tree.topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></label><button className="btn-primary" type="submit">Link parent {"->"} child</button></form>)}
          </aside>
        </div>
      )}
    </div>
  );
}



