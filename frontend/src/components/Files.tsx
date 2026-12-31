import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, post } from "./api";

type File = { id: number; title: string };
type View = { topic: File[]; course: File[]; found: File[]; course_id: number | null };

/** Your files for a topic or a course, with attach and remove right here. */
export function Files({ topicId, courseId }: { topicId?: number; courseId?: number }) {
  const [view, setView] = useState<View | null>(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const fail = (e: unknown) => setError((e as Error).message);
  const load = () => api<View>(`/api/library/attach?${topicId ? `topic_id=${topicId}` : `course_id=${courseId}`}&search=${encodeURIComponent(search)}`)
    .then((v) => { setView(v); setError(""); }).catch(fail);
  useEffect(() => { const wait = window.setTimeout(load, search ? 250 : 0); return () => window.clearTimeout(wait); }, [topicId, courseId, search]);
  if (!view) return error ? <p className="banner banner-error">{error}</p> : null;

  const attach = (id: number, toCourse: boolean) => (toCourse
    ? post("/api/library/course-links", { course_id: view.course_id, resource_id: id }).then(() => post(`/api/tree/organise/linked?course_id=${view.course_id}&resource_id=${id}`))
    : post("/api/library/links", { topic_id: topicId, resource_id: id })).then(load).catch(fail);
  const remove = (id: number) => api(topicId ? `/api/library/links?topic_id=${topicId}&resource_id=${id}` : `/api/library/course-links?course_id=${view.course_id}&resource_id=${id}`, { method: "DELETE" }).then(load).catch(fail);
  const mine = topicId ? view.topic : view.course;
  const open = (f: File) => <a href={`/api/library/resources/${f.id}/open`} target="_blank" rel="noreferrer">{f.title}</a>;

  return (
    <details className="fold panel-fold">
      <summary>My files ({mine.length}{topicId && view.course.length ? `, and ${view.course.length} for the course` : ""})</summary>
      {error && <p className="banner banner-error" role="status">{error}</p>}
      <ul className="waiting-list">
        {mine.map((f) => <li key={f.id}><span>{open(f)}</span><button type="button" className="btn-ghost" onClick={() => remove(f.id)}>Remove</button></li>)}
        {topicId && view.course.filter((f) => !mine.some((m) => m.id === f.id)).map((f) => <li key={`c${f.id}`}><span>{open(f)}<small>for the whole course</small></span><button type="button" className="btn-ghost" onClick={() => attach(f.id, false)}>Use for this topic</button></li>)}
      </ul>
      <input className="input" type="search" aria-label="Search your files to attach" placeholder="Search your files to attach..." value={search} onChange={(e) => setSearch(e.target.value)} />
      <p className="panel-sub">{search ? "Matches" : view.found.length ? "These look like they belong" : <>No likely files. Search, or <Link to="/library">add files in Library</Link>.</>}</p>
      <ul className="waiting-list">
        {view.found.map((f) => (
          <li key={f.id}><span>{open(f)}</span>
            <span className="rate-row">
              {topicId ? <button type="button" className="btn-secondary" onClick={() => attach(f.id, false)}>Attach</button> : null}
              {view.course_id ? <button type="button" className="btn-ghost" onClick={() => attach(f.id, true)}>{topicId ? "To the course" : "Attach"}</button> : null}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
