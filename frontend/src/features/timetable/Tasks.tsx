import { useEffect, useState } from "react";
import { api, post } from "../../components/api";

type Task = { id: number; title: string; kind: string; due: string; minutes: number; spent: number };
type Data = { tasks: Task[]; topics: { id: number; title: string; course_id: number | null }[] };
const EMPTY = { id: 0, title: "", kind: "assignment", due: "", size: "", course_id: 0, topic_id: 0 };

export function Tasks({ courses, version }: { courses: { id: number; title: string }[]; version: number }) {
  const [data, setData] = useState<Data>({ tasks: [], topics: [] });
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const fail = (e: unknown) => setError((e as Error).message);
  useEffect(() => { api<Data>("/api/planner/tasks").then(setData).catch(fail); }, [version]);
  const set = (patch: Partial<typeof EMPTY>) => { setForm({ ...form, ...patch }); setError(""); };

  const add = () => (form.id
    ? api<Data>(`/api/planner/tasks/${form.id}`, { method: "PUT", body: JSON.stringify({ title: form.title, due: form.due, size: form.size || null }) })
    : post<Data>("/api/planner/tasks", { title: form.title, kind: form.kind, due: form.due, size: form.size || "medium", course_id: form.course_id || null, topic_id: form.topic_id || null }))
    .then((d) => { setData(d); setForm(EMPTY); }).catch(fail);
  const finish = (id: number) => post<Data>(`/api/planner/tasks/${id}/finish`).then(setData).catch(fail);
  const topics = data.topics.filter((t) => !form.course_id || t.course_id === form.course_id);

  return (
    <section className="panel">
      <div className="panel-header"><div><h3 className="panel-title">Assignments, projects and goals</h3><p className="panel-sub">Split over your free days. No hours needed: Alverri learns from your real time. One extra at a time, ending in a working project.</p></div></div>
      {error && <div className="banner banner-error" role="status">{error}</div>}
      <ul className="note-list">
        {data.tasks.map((t) => (
          <li key={t.id}>{t.due}: <strong>{t.title}</strong> ({t.kind}, {Math.min(100, Math.round((100 * t.spent) / t.minutes))}%) <button type="button" className="btn-ghost" onClick={() => setForm({ ...EMPTY, id: t.id, title: t.title, kind: t.kind, due: t.due })}>Change</button> <button type="button" className="btn-ghost" onClick={() => finish(t.id)}>Finished</button></li>
        ))}
      </ul>
      <div className="rate-row">
        <input className="input" aria-label="Name" placeholder="e.g. Lab report 2" value={form.title} onChange={(e) => set({ title: e.target.value })} />
        <select className="input" aria-label="Kind" value={form.kind} onChange={(e) => set({ kind: e.target.value })}>
          <option value="assignment">Assignment</option><option value="project">Project</option><option value="quiz">Quiz</option><option value="goal">Goal</option><option value="extra">Extra (something new)</option>
        </select>
        <label className="field"><span>By when</span><input className="input" type="date" value={form.due} onChange={(e) => set({ due: e.target.value })} /></label>
        <label className="field"><span>How big it feels</span><select className="input" value={form.size} onChange={(e) => set({ size: e.target.value })}><option value="">{form.id ? "Leave as it is" : "Not sure"}</option><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select></label>
      </div>
      <div className="rate-row">
        <select className="input" aria-label="Course" value={form.course_id} onChange={(e) => set({ course_id: Number(e.target.value), topic_id: 0 })}>
          <option value={0}>No course</option>
          {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
        <select className="input" aria-label="Topic" value={form.topic_id} onChange={(e) => set({ topic_id: Number(e.target.value) })}>
          <option value={0}>No topic</option>
          {topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
        </select>
        <button type="button" className="btn-secondary" onClick={add} disabled={!form.title.trim() || !form.due}>{form.id ? "Save change" : "Add"}</button>
        {form.id > 0 && <button type="button" className="btn-ghost" onClick={() => setForm(EMPTY)}>Cancel</button>}
      </div>
    </section>
  );
}
