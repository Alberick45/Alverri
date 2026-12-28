import { useEffect, useMemo, useState } from "react";
import { LibraryPanel } from "../library/LibraryPanel";

type Course = { id: number; title: string; credits: number; status?: string };
type Topic = {
  id: number;
  title: string;
  kind: "school" | "personal" | "research";
  course_id: number | null;
  course_title: string | null;
  course_status?: string;
  children_ids: number[];
  parent_ids: number[];
};
type Tree = { topics: Topic[]; links: { parent_id: number; child_id: number }[]; roots: Topic[] };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as any).detail || `Request failed (${res.status})`);
  }
  return res.json();
}

const kindLabel: Record<Topic["kind"], string> = { school: "School", personal: "Personal", research: "Research" };

export function TreePage() {
  const [tree, setTree] = useState<Tree>({ topics: [], links: [], roots: [] });
  const [courses, setCourses] = useState<Course[]>([]);
  const [allCourses, setAllCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [courseTitle, setCourseTitle] = useState("");
  const [courseCredits, setCourseCredits] = useState("3");
  const [topicTitle, setTopicTitle] = useState("");
  const [topicKind, setTopicKind] = useState<Topic["kind"]>("school");
  const [topicCourseId, setTopicCourseId] = useState<string>("");
  const [parentId, setParentId] = useState<string>("");
  const [childId, setChildId] = useState<string>("");

  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
  const [focusId, setFocusId] = useState<number | null>(null);
  const [drawer, setDrawer] = useState<null | "topic" | "link" | "course">(null);

  const topicsById = useMemo(() => {
    const m = new Map<number, Topic>();
    tree.topics.forEach((t) => m.set(t.id, t));
    return m;
  }, [tree]);

  async function refresh() {
    setLoading(true);
    try {
      const [t, c, ac] = await Promise.all([api<Tree>("/api/tree"), api<Course[]>("/api/tree/courses"), api<Course[]>("/api/tree/courses?include_hidden=true")]);
      setTree(t);
      setCourses(c);
      setAllCourses(ac);
      setError(null);
    } catch (e: any) {
      setError(e.message || "Could not load tree");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { refresh(); }, []);

  useEffect(() => {
    function onAdd(e: Event) {
      const detail = (e as CustomEvent).detail as { kind?: string } | undefined;
      if (detail?.kind === "topic") setDrawer("topic");
      if (detail?.kind === "link") setDrawer("link");
      if (detail?.kind === "file") {
        document.getElementById("library-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
        window.dispatchEvent(new CustomEvent("alverri:open-file-picker"));
      }
    }
    window.addEventListener("alverri:add", onAdd as EventListener);
    return () => window.removeEventListener("alverri:add", onAdd as EventListener);
  }, []);

  useEffect(() => {
    if (!drawer) return;
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") setDrawer(null); }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  async function onAddCourse(e: React.FormEvent) {
    e.preventDefault(); setError(null); setNotice(null);
    try {
      await api("/api/tree/courses", { method: "POST", body: JSON.stringify({ title: courseTitle, credits: Number(courseCredits) || 0 }) });
      setCourseTitle(""); setCourseCredits("3"); setNotice("Course added."); await refresh();
    } catch (e: any) { setError(e.message); }
  }
  async function onAddTopic(e: React.FormEvent) {
    e.preventDefault(); setError(null); setNotice(null);
    try {
      await api("/api/tree/topics", { method: "POST", body: JSON.stringify({ title: topicTitle, kind: topicKind, course_id: topicCourseId ? Number(topicCourseId) : null }) });
      setTopicTitle(""); setNotice("Topic added."); setDrawer(null); await refresh();
    } catch (e: any) { setError(e.message); }
  }
  async function onLink(e: React.FormEvent) {
    e.preventDefault(); setError(null); setNotice(null);
    if (!parentId || !childId) { setError("Pick a parent and a child topic."); return; }
    try {
      await api("/api/tree/links", { method: "POST", body: JSON.stringify({ parent_id: Number(parentId), child_id: Number(childId) }) });
      setNotice("Topics linked."); setDrawer(null); await refresh();
    } catch (e: any) { setError(e.message); }
  }
  async function setCourseStatus(id: number, status: string) {
    setError(null); setNotice(null);
    try { await api(`/api/tree/courses/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }); setNotice(`Course marked ${status}.`); await refresh(); }
    catch (e: any) { setError(e.message); }
  }

  const q = query.trim().toLowerCase();
  const matchIds = useMemo(() => {
    if (!q) return null;
    const s = new Set<number>();
    for (const t of tree.topics) {
      const hay = `${t.title} ${t.kind} ${t.course_title || ""}`.toLowerCase();
      if (hay.includes(q)) s.add(t.id);
    }
    return s;
  }, [q, tree.topics]);

  const visibleIds = useMemo(() => {
    if (!matchIds) return null;
    const v = new Set<number>(matchIds);
    const stack = Array.from(matchIds);
    while (stack.length) {
      const id = stack.pop()!;
      const node = topicsById.get(id);
      if (!node) continue;
      for (const pid of node.parent_ids) { if (!v.has(pid)) { v.add(pid); stack.push(pid); } }
    }
    return v;
  }, [matchIds, topicsById]);

  function toggleCollapse(id: number) {
    setCollapsed((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  }
  function expandAll() { setCollapsed(new Set()); }
  function collapseAll() { setCollapsed(new Set(tree.topics.filter(t => t.children_ids.length > 0).map(t => t.id))); }

  function renderNode(id: number, depth: number, trail: Set<number>) {
    const node = topicsById.get(id);
    if (!node) return null;
    if (visibleIds && !visibleIds.has(id)) return null;
    const cycleGuard = trail.has(id);
    const nextTrail = new Set(trail);
    nextTrail.add(id);
    const isCollapsed = collapsed.has(id);
    const isMatch = matchIds?.has(id);
    const isFocus = focusId === id;
    const hasKids = node.children_ids.length > 0;
    const hiddenKidCount = hasKids ? node.children_ids.filter(cid => !visibleIds || visibleIds.has(cid)).length : 0;

    return (
      <div key={`${id}-${depth}-${Array.from(trail).slice(-2).join("-")}`} className="tree-node" style={{ marginLeft: depth === 0 ? 0 : 20 }}>
        <div className={`tree-node-card ${isMatch ? "is-match" : ""} ${isFocus ? "is-focus" : ""}`} onClick={() => setFocusId(id)}>
          <div className="tree-node-top">
            <button
              type="button"
              className={`tree-toggle ${hasKids ? "" : "is-leaf"}`}
              onClick={(e) => { e.stopPropagation(); if (hasKids) toggleCollapse(id); }}
              aria-label={hasKids ? (isCollapsed ? "Expand" : "Collapse") : "Leaf topic"}
              aria-expanded={hasKids ? !isCollapsed : undefined}
            >
              {hasKids ? (isCollapsed ? "▸" : "▾") : "•"}
            </button>
            <span className="tree-dot" aria-hidden="true" />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="tree-node-title">{node.title}</div>
              <div className="tree-node-meta">
                <span className={`kind-pill kind-${node.kind}`}>{kindLabel[node.kind]}</span>
                {node.course_title && <span className="tree-course">{node.course_title}</span>}
                {node.parent_ids.length > 1 && <span className="multi-pill" title="This topic appears under more than one parent">{node.parent_ids.length} parents</span>}
                {hasKids && <span className="tree-course">{node.children_ids.length} subtopic{node.children_ids.length === 1 ? "" : "s"}</span>}
              </div>
            </div>
          </div>
          {node.parent_ids.length > 0 && (
            <div className="tree-parents">
              <span className="tree-parents-label">Under:</span>
              {node.parent_ids.map((pid) => (
                <button type="button" key={pid} className="parent-chip parent-chip-btn" onClick={(e) => { e.stopPropagation(); setFocusId(pid); setQuery(topicsById.get(pid)?.title || ""); }}>
                  {topicsById.get(pid)?.title || `#${pid}`}
                </button>
              ))}
            </div>
          )}
        </div>
        {!cycleGuard && hasKids && !isCollapsed && (
          <div className="tree-children">
            {node.children_ids.map((cid) => renderNode(cid, depth + 1, nextTrail))}
            {visibleIds && hiddenKidCount === 0 && <div className="tree-muted">No matching subtopics.</div>}
          </div>
        )}
      </div>
    );
  }

  const roots = tree.roots;
  const all = tree.topics;
  const shownCount = visibleIds ? visibleIds.size : all.length;

  return (
    <div className="page">
      <header className="page-header reveal">
        <div>
          <div className="page-kicker"><span className="kicker-dot" />See how everything connects</div>
          <h1 className="page-title">Knowledge tree</h1>
          <p className="page-sub">
            Your subjects and topics, mapped as a living tree. A topic can belong to more than one branch.
          </p>
        </div>
        <div className="header-meta">
          <div className="pill"><strong>{all.length}</strong> topics</div>
          <div className="pill"><strong>{courses.length}</strong> courses</div>
          <div className="pill"><strong>{tree.links.length}</strong> links</div>
        </div>
      </header>

      {(error || notice) && (
        <div className={`banner reveal ${error ? "banner-error" : "banner-ok"}`} role="status">{error || notice}</div>
      )}

      <div className="tree-layout tree-layout-wide">
        <section className="panel reveal d2 tree-panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Your tree</h3>
              <p className="panel-sub">Search, collapse, and focus topics. A topic can appear under multiple parents.</p>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="btn-primary" onClick={() => setDrawer("topic")}>+ Add topic</button>
              <button type="button" className="btn-secondary" onClick={() => setDrawer("link")}>Link topics</button>
            </div>
          </div>

          <div className="tree-toolbar">
            <input className="input tree-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search topics, courses, kind..." />
            <div className="tree-toolbar-actions">
              <button type="button" className="btn-ghost" onClick={expandAll}>Expand all</button>
              <button type="button" className="btn-ghost" onClick={collapseAll}>Collapse all</button>
              {query && <button type="button" className="btn-ghost" onClick={() => { setQuery(""); setFocusId(null); }}>Clear</button>}
            </div>
          </div>
          <div className="tree-meta-line">
            <span>Showing {shownCount} of {all.length}</span>
            {focusId && topicsById.get(focusId) && <span className="tree-focus">Focused: <strong>{topicsById.get(focusId)?.title}</strong></span>}
          </div>

          {loading ? (
            <p className="empty-note">Loading your tree...</p>
          ) : all.length === 0 ? (
            <div className="empty-tree">
              <div className="empty-tree-orb" aria-hidden="true" />
              <p className="empty-note"><strong>No topics yet.</strong> Add a course and a few topics, then link them to see your knowledge tree grow.</p>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button type="button" className="btn-primary" onClick={() => setDrawer("course")}>Add a course</button>
                <button type="button" className="btn-secondary" onClick={() => setDrawer("topic")}>Add a topic</button>
              </div>
            </div>
          ) : (
            <div className="tree-view">
              {roots.length > 0 ? (
                <div className="tree-group">
                  {roots.map((r) => renderNode(r.id, 0, new Set()))}
                </div>
              ) : (
                <div className="tree-group">
                  {all.map((t) => renderNode(t.id, 0, new Set()))}
                </div>
              )}
              {q && shownCount === 0 && <p className="empty-note">No topics match "{query}".</p>}
            </div>
          )}
        </section>

        <div className="stack">
          <section className="panel reveal d3">
            <div className="panel-header"><div><h3 className="panel-title">Courses</h3><p className="panel-sub">Manage courses and their status.</p></div><button type="button" className="btn-secondary" onClick={() => setDrawer("course")}>+ Course</button></div>
            {allCourses.length === 0 ? <p className="empty-note">No courses yet.</p> : <div className="list-block">
              {allCourses.map((c) => (
                <div className="row" key={c.id}>
                  <div style={{ minWidth: 0 }}>
                    <div className="row-title">{c.title}</div>
                    <div className="row-sub">{c.credits} credits · {c.status || "active"}</div>
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <button className="btn-ghost" type="button" onClick={() => setCourseStatus(c.id, "active")}>Active</button>
                    <button className="btn-ghost" type="button" onClick={() => setCourseStatus(c.id, "done")}>Done</button>
                    <button className="btn-ghost" type="button" onClick={() => setCourseStatus(c.id, "archived")}>Archive</button>
                    <button className="btn-danger" type="button" onClick={() => { if (window.confirm("Delete this course from Alverri? This removes only Alverri's record/links. Your files on disk are not deleted.")) setCourseStatus(c.id, "deleted"); }}>Delete</button>
                  </div>
                </div>
              ))}
            </div>}
          </section>
        </div>
      </div>

      <LibraryPanel />

      {drawer && (
        <div className="drawer-backdrop" role="dialog" aria-modal="true" aria-label="Add to tree" onMouseDown={(e) => { if (e.target === e.currentTarget) setDrawer(null); }}>
          <aside className="drawer-panel">
            <div className="drawer-head">
              <div>
                <h3 className="panel-title" style={{ marginBottom: 4 }}>{drawer === "topic" ? "Add a topic" : drawer === "link" ? "Link topics" : "Add a course"}</h3>
                <p className="panel-sub">{drawer === "topic" ? "A topic can be school, personal, or research." : drawer === "link" ? "Make one topic a child of another. A topic can have several parents." : "Group topics by subject and credits."}</p>
              </div>
              <button className="btn-danger" type="button" onClick={() => setDrawer(null)}>Close</button>
            </div>

            {drawer === "course" && (
              <form className="form" onSubmit={onAddCourse}>
                <label className="field"><span>Course title</span><input className="input" value={courseTitle} onChange={(e) => setCourseTitle(e.target.value)} placeholder="e.g. Computer Science" required /></label>
                <label className="field"><span>Credits</span><input className="input" type="number" min={0} step={0.5} value={courseCredits} onChange={(e) => setCourseCredits(e.target.value)} /></label>
                <button className="btn-primary" type="submit">Add course</button>
              </form>
            )}

            {drawer === "topic" && (
              <form className="form" onSubmit={onAddTopic}>
                <label className="field"><span>Topic title</span><input className="input" value={topicTitle} onChange={(e) => setTopicTitle(e.target.value)} placeholder="e.g. UI design" required /></label>
                <div className="field-row">
                  <label className="field"><span>Kind</span>
                    <select className="input" value={topicKind} onChange={(e) => setTopicKind(e.target.value as Topic["kind"])}>
                      <option value="school">School</option><option value="personal">Personal</option><option value="research">Research</option>
                    </select>
                  </label>
                  <label className="field"><span>Course (optional)</span>
                    <select className="input" value={topicCourseId} onChange={(e) => setTopicCourseId(e.target.value)}>
                      <option value="">No course</option>
                      {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                    </select>
                  </label>
                </div>
                <button className="btn-primary" type="submit">Add topic</button>
              </form>
            )}

            {drawer === "link" && (
              <form className="form" onSubmit={onLink}>
                <label className="field"><span>Parent topic</span>
                  <select className="input" value={parentId} onChange={(e) => setParentId(e.target.value)}>
                    <option value="">Choose parent...</option>
                    {all.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                  </select>
                </label>
                <label className="field"><span>Child topic</span>
                  <select className="input" value={childId} onChange={(e) => setChildId(e.target.value)}>
                    <option value="">Choose child...</option>
                    {all.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                  </select>
                </label>
                <button className="btn-primary" type="submit">Link parent {"->"} child</button>
                <p className="empty-note" style={{ marginTop: 0 }}>Cycles are refused to keep the tree safe.</p>
              </form>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
