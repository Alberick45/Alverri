import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../components/api";
import { AddDrawer, type DrawerKind } from "./AddDrawer";
import { CourseFilter, inFilter, type Filter } from "./CourseFilter";
import { FromFileDrawer } from "./FromFileDrawer";
import { CoursePanel, TopicPanel } from "./TopicPanel";
import { OrganiseDrawer, worthSorting, type Group } from "./OrganiseDrawer";
import { TreeMap } from "./TreeMap";
import type { Course, Resource, Tree } from "./types";

// three.js is large, so it is fetched only when the map is opened
import { Similar } from "./Similar";

const Galaxy = lazy(() => import("./Galaxy"));

type Sel = { kind: "topic" | "course"; id: number } | null;
const OLD_KEY = "alverri.topicStatus";

const patch = (path: string, status: string) => api(path, { method: "PATCH", body: JSON.stringify({ status }) });

/** Done and Delete used to be kept only in this browser. Move them into the database once. */
async function moveOldStatuses() {
  const old = JSON.parse(localStorage.getItem(OLD_KEY) || "{}") as Record<string, string>;
  const map: Record<string, string> = { solid: "done", deleted: "deleted" };
  for (const [id, value] of Object.entries(old)) {
    if (map[value]) await patch(`/api/tree/topics/${id}/status`, map[value]).catch(() => {});
  }
  localStorage.removeItem(OLD_KEY);
}

export function TreePage() {
  const nav = useNavigate();
  const [tree, setTree] = useState<Tree>({ topics: [], hidden: [] });
  const [courses, setCourses] = useState<Course[]>([]);
  const [selected, setSelected] = useState<Sel>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [unsorted, setUnsorted] = useState<Group[]>([]);
  const [sorting, setSorting] = useState(false);
  const [galaxy, setGalaxy] = useState(false);
  const closeGalaxy = useCallback(() => setGalaxy(false), []);
  const [progress, setProgress] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<DrawerKind | null>(null);
  const [source, setSource] = useState<{ file: Resource; courseId: number | null } | null>(null);
  const [message, setMessage] = useState<{ error?: boolean; text: string } | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [t, c] = await Promise.all([api<Tree>("/api/tree"), api<Course[]>("/api/tree/courses?include_hidden=true")]);
      setTree(t); setCourses(c);
      const found = await api<{ groups: Group[]; status: { running: boolean } }>("/api/tree/organise");
      setUnsorted(found.groups);
      if (found.status.running) setProgress("Reading your files...");
      setSelected((s) => s && (s.kind === "course" || t.topics.some((x) => x.id === s.id)) ? s : t.topics[0] ? { kind: "topic", id: t.topics[0].id } : null);
    } catch (e) { setMessage({ error: true, text: (e as Error).message }); }
  }, []);

  useEffect(() => { moveOldStatuses().then(refresh); }, [refresh]);
  useEffect(() => {
    function onAdd(e: Event) {
      const kind = (e as CustomEvent<{ kind?: string }>).detail?.kind;
      if (kind === "topic" || kind === "link") setDrawer(kind);
    }
    window.addEventListener("alverri:add", onAdd);
    return () => window.removeEventListener("alverri:add", onAdd);
  }, []);

  async function setStatus(path: string, status: string) {
    try { await patch(path, status); setMessage(null); await refresh(); }
    catch (e) { setMessage({ error: true, text: (e as Error).message }); }
  }

  // while files are being read, show how far along it is
  useEffect(() => {
    if (progress === null) return;
    const timer = setInterval(async () => {
      try {
        const st = await api<{ running: boolean; done: number; total: number; added: number; current: string; errors: string[] }>("/api/tree/organise/status");
        if (st.running) { setProgress(`Reading ${st.done + 1} of ${st.total}: ${st.current}`); return; }
        setProgress(null);
        setMessage({ error: st.errors.length > 0, text: `Read ${st.done} files and added ${st.added} topics.${st.errors.length ? ` ${st.errors.length} could not be read: ${st.errors.join("; ")}` : ""}` });
        await refresh();
      } catch (e) { setProgress(null); setMessage({ error: true, text: (e as Error).message }); }
    }, 1500);
    return () => clearInterval(timer);
  }, [progress === null, refresh]);

  const q = query.trim().toLowerCase();
  // a search looks everywhere, whatever course is picked
  const visible = useMemo(() => tree.topics.filter((t) => (q ? `${t.title} ${t.kind} ${t.course_title || ""}`.toLowerCase().includes(q) : inFilter(t, filter))), [tree.topics, q, filter]);
  function pick(next: Filter) {
    setFilter(next); setQuery("");
    if (typeof next === "number") setSelected({ kind: "course", id: next });
    else {
      const first = tree.topics.find((t) => inFilter(t, next));
      setSelected(first ? { kind: "topic", id: first.id } : null);
    }
  }
  const topic = selected?.kind === "topic" ? tree.topics.find((t) => t.id === selected.id) : undefined;
  const course = selected?.kind === "course" ? courses.find((c) => c.id === selected.id) : undefined;

  return (
    <div className="page tree-page-redesign">
      <header className="tree-slim-header">
        <div className="tree-slim-left">
          <h1 className="tree-slim-title">Knowledge tree</h1>
          <CourseFilter courses={courses.filter((c) => !["archived", "deleted", "research"].includes(c.status || "active"))} topics={tree.topics} filter={filter} onPick={pick} onNewCourse={() => setDrawer("course")} />
        </div>
        <div className="tree-slim-right">
          <input className="input tree-search-slim" aria-label="Search topics" placeholder="Search topics" value={query} onChange={(e) => setQuery(e.target.value)} />
          <button type="button" className="btn-secondary" onClick={() => setDrawer("topic")}>+ Topic</button>
          <button type="button" className="btn-primary" onClick={() => setGalaxy(true)}>3D map</button>
        </div>
      </header>

      {message && <div className={`banner ${message.error ? "banner-error" : "banner-ok"}`} role="status">{message.text}</div>}

      {progress !== null && <div className="banner banner-ok" role="status">{progress}</div>}
      {progress === null && unsorted.some(worthSorting) && (
        <div className="banner banner-ok organise-note">
          <span>{unsorted.reduce((n, g) => n + g.files.length, 0)} files in your library are not in a course yet.</span>
          <button type="button" className="btn-secondary" onClick={() => setSorting(true)}>Sort them into courses</button>
        </div>
      )}

      <Similar onChanged={refresh} />

      <div className="map-layout">
        <TreeMap key={String(filter)} topics={visible} searching={!!q} startOpen={typeof filter === "number"} selectedId={topic?.id ?? null} onSelect={(id) => setSelected({ kind: "topic", id })} onAdd={() => (filter === "research" ? nav("/research") : setDrawer("topic"))} />
        <aside className="map-panel" aria-label="Selection panel">
          {topic ? <TopicPanel topic={topic} onStatus={(s) => setStatus(`/api/tree/topics/${topic.id}/status`, s)} onLink={() => setDrawer("link")} onTopics={(file) => setSource({ file, courseId: topic.course_id })} />
            : course ? <CoursePanel course={course} onStatus={(s) => setStatus(`/api/tree/courses/${course.id}/status`, s)} onTopics={(file) => setSource({ file, courseId: course.id })} />
            : filter === "research" ? <div className="empty-note">No research topics yet. <button type="button" className="btn-secondary" onClick={() => nav("/research")}>Start one on the research board</button></div>
            : <div className="empty-note">Select a topic or course.</div>}
          {tree.hidden.length > 0 && (
            <details className="hidden-list">
              <summary>Hidden topics ({tree.hidden.length})</summary>
              {tree.hidden.map((t) => (
                <div key={t.id} className="map-panel-row"><span>{t.title} · {t.status}</span><button type="button" className="btn-ghost" onClick={() => setStatus(`/api/tree/topics/${t.id}/status`, "active")}>Restore</button></div>
              ))}
            </details>
          )}
        </aside>
      </div>

      {galaxy && (
        <Suspense fallback={<div className="galaxy-back"><p className="galaxy-bar">Building the map…</p></div>}>
          <Galaxy courses={courses} topics={tree.topics} onClose={closeGalaxy} onPick={(id) => { setGalaxy(false); pick(id > 0 ? id : id === -1 ? "research" : "all"); }} />
        </Suspense>
      )}

      {sorting && <OrganiseDrawer groups={unsorted} onClose={() => setSorting(false)} onStarted={() => { setSorting(false); setMessage(null); setProgress("Reading your files..."); }} />}

      {source && (
        <FromFileDrawer file={source.file} courseId={source.courseId} onClose={() => setSource(null)}
          onAdded={async (text) => { setSource(null); setMessage({ text }); await refresh(); }} />
      )}

      {drawer && (
        <AddDrawer kind={drawer} courses={courses} topics={tree.topics} parent={topic?.id ?? null} onClose={() => setDrawer(null)}
          onSaved={async (text, id) => { setDrawer(null); setMessage({ text }); await refresh(); if (id) setSelected({ kind: "topic", id }); }} />
      )}
    </div>
  );
}
