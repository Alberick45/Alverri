import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, post } from "../../components/api";
import { Classes } from "./Classes";
import { Interests } from "./Interests";
import { Tasks } from "./Tasks";

type Slot = { weekday: number; start: string; minutes: number; course_id: number | null; topic_id: number | null };
type Settings = { subjects_per_day: number; research_per_day: number; topics_per_course: number; accept_by: string };
type Named = { id: number; title: string };
type Data = { slots: Slot[]; settings: Settings; tests: { id: number; course_id: number; date: string }[]; courses: Named[]; research: Named[] };
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function TimetablePage() {
  const [data, setData] = useState<Data | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [test, setTest] = useState({ course_id: 0, date: "" });
  const [msg, setMsg] = useState<{ error?: boolean; text: string } | null>(null);
  const [changed, setChanged] = useState(false);
  const [taskVersion, setTaskVersion] = useState(0);

  const fail = (e: unknown) => setMsg({ error: true, text: (e as Error).message });
  function show(d: Data) { setData(d); setSlots(d.slots); setSettings(d.settings); setChanged(false); }
  useEffect(() => { api<Data>("/api/planner/timetable").then(show).catch(fail); }, []);
  if (!data || !settings) return <div className="page">{msg && <div className="banner banner-error">{msg.text}</div>}</div>;

  const edit = (next: Slot[]) => { setSlots(next); setChanged(true); setMsg(null); };
  const set = (patch: Partial<Settings>) => { setSettings({ ...settings, ...patch }); setChanged(true); setMsg(null); };
  const change = (i: number, patch: Partial<Slot>) => edit(slots.map((s, n) => (n === i ? { ...s, ...patch } : s)));
  const focus = (s: Slot) => (s.course_id ? `c${s.course_id}` : s.topic_id ? `t${s.topic_id}` : "");
  const pick = (v: string) => ({ course_id: v.startsWith("c") ? Number(v.slice(1)) : null, topic_id: v.startsWith("t") ? Number(v.slice(1)) : null });

  const save = () => api<Data>("/api/planner/timetable", { method: "PUT", body: JSON.stringify({ slots, settings }) })
    .then((d) => { show(d); setMsg({ text: "Saved. Today shows your suggestions." }); }).catch(fail);
  const addTest = () => post<Data>("/api/planner/tests", test).then((d) => { setData(d); setTest({ course_id: 0, date: "" }); }).catch(fail);
  const removeTest = (id: number) => api<Data>(`/api/planner/tests/${id}`, { method: "DELETE" }).then(setData).catch(fail);
  const number = (key: keyof Settings, label: string, max: number, min = 1) => (
    <label className="field"><span>{label}</span><input className="input" type="number" min={min} max={max} value={settings[key]} onChange={(e) => set({ [key]: Number(e.target.value) })} /></label>
  );

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">My plan</h1>
          <p className="page-sub">Your school timetable, deadlines and interests. Alverri uses them for <Link to="/">Today</Link>.</p>
        </div>
      </header>
      {msg && <div className={`banner ${msg.error ? "banner-error" : "banner-ok"}`} role="status">{msg.text}</div>}
      <div className="stack">
        <Classes />
        <section className="panel">
          <div className="panel-header"><div><h3 className="panel-title">Tests</h3><p className="panel-sub">A course with a test coming is planned first.</p></div></div>
          <ul className="note-list">
            {data.tests.map((t) => <li key={t.id}>{t.date}: {data.courses.find((c) => c.id === t.course_id)?.title || "Course"} <button type="button" className="btn-ghost" onClick={() => removeTest(t.id)}>Remove</button></li>)}
          </ul>
          <div className="rate-row">
            <select className="input" aria-label="Course with a test" value={test.course_id} onChange={(e) => setTest({ ...test, course_id: Number(e.target.value) })}>
              <option value={0}>Choose a course</option>
              {data.courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
            <input className="input" type="date" aria-label="Test date" value={test.date} onChange={(e) => setTest({ ...test, date: e.target.value })} />
            <button type="button" className="btn-secondary" onClick={addTest} disabled={!test.course_id || !test.date}>Add test</button>
          </div>
        </section>
        <Tasks courses={data.courses} version={taskVersion} />
        <Interests onChanged={() => setTaskVersion((v) => v + 1)} />
        <details className="fold panel-fold">
          <summary>Custom: set your own free times (optional)</summary>
          <div className="stack">
        <section className="panel">
          <div className="panel-header"><div><h3 className="panel-title">When you are free</h3><p className="panel-sub">A day with no time is a rest day. “What to learn” is optional.</p></div></div>
          {DAYS.map((day, weekday) => (
            <div key={day} className="day-row">
              <strong>{day}</strong>
              <div>
                {slots.map((s, i) => s.weekday === weekday && (
                  <div key={i} className="rate-row">
                    <input className="input" type="time" aria-label={`${day} start`} value={s.start} onChange={(e) => change(i, { start: e.target.value })} />
                    <input className="input days" type="number" min={10} max={600} aria-label={`${day} minutes`} value={s.minutes} onChange={(e) => change(i, { minutes: Number(e.target.value) })} /> <span>min</span>
                    <select className="input" aria-label={`${day} what to learn`} value={focus(s)} onChange={(e) => change(i, pick(e.target.value))}>
                      <option value="">Let Alverri suggest</option>
                      <optgroup label="Courses">{data.courses.map((c) => <option key={c.id} value={`c${c.id}`}>{c.title}</option>)}</optgroup>
                      <optgroup label="Research">{data.research.map((t) => <option key={t.id} value={`t${t.id}`}>{t.title}</option>)}</optgroup>
                    </select>
                    <button type="button" className="btn-ghost" onClick={() => edit(slots.filter((_, n) => n !== i))}>Remove</button>
                  </div>
                ))}
                <button type="button" className="btn-ghost" onClick={() => edit([...slots, { weekday, start: "17:00", minutes: 60, course_id: null, topic_id: null }])}>+ Add time</button>
              </div>
            </div>
          ))}
        </section>
        <section className="panel">
          <div className="panel-header"><div><h3 className="panel-title">Each day</h3><p className="panel-sub">Spare time goes to more topics, up to your limit per course. A test within a week lifts it.</p></div></div>
          <div className="rate-row">
            {number("subjects_per_day", "Subjects a day", 8)}
            {number("research_per_day", "Of them research", 8, 0)}
            {number("topics_per_course", "Most topics per course", 12)}
            <label className="field"><span>Accept for me at</span><input className="input" type="time" value={settings.accept_by} onChange={(e) => set({ accept_by: e.target.value })} /></label>
          </div>
          <button type="button" className="btn-primary" onClick={save} disabled={!changed}>Save timetable</button>
        </section>
          </div>
        </details>
      </div>
    </div>
  );
}
