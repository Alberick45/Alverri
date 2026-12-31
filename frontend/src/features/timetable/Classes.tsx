import { useEffect, useState } from "react";
import { api, post } from "../../components/api";

type Row = { weekday: number; start: string; finish: string; title: string; course_id: number | null };
type Term = { name: string; start: string; finish: string };
type Data = { classes: Row[]; term: Term | null; presets: { name: string; start: string; end: string }[]; courses: { id: number; title: string }[]; picture_prompt: string };
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const put = <T,>(path: string, body: unknown) => api<T>(path, { method: "PUT", body: JSON.stringify(body) });

export function Classes() {
  const [data, setData] = useState<Data | null>(null);
  const [text, setText] = useState("");
  const [read, setRead] = useState<Row[] | null>(null);
  const [term, setTerm] = useState<Term>({ name: "", start: "", finish: "" });
  const [msg, setMsg] = useState("");
  const show = (d: Data) => { setData(d); if (d.term) setTerm(d.term); };
  const fail = (e: unknown) => setMsg((e as Error).message);
  useEffect(() => { api<Data>("/api/life/school").then(show).catch(fail); }, []);
  if (!data) return null;

  const check = () => post<{ classes: Row[] }>("/api/life/school/read", { text }).then((r) => {
    setRead(r.classes); setMsg(r.classes.length ? "Check these, then save." : "No classes found. Put each as: Monday 8:00-10:00 Computer Networks");
  }).catch(fail);
  const open = (file?: File) => {
    if (!file) return;
    setMsg("Reading the file...");
    api<{ text: string }>(`/api/life/school/file?name=${encodeURIComponent(file.name)}`, { method: "POST", body: file, headers: { "Content-Type": "application/octet-stream" } })
      .then((r) => { setText(r.text); setRead(null); setMsg("Check this against your timetable, as lines can be missed. Then press Read it."); }).catch(fail);
  };
  const save = (classes: Row[]) => put<Data>("/api/life/school/classes", { classes }).then((d) => { show(d); setRead(null); setText(""); setMsg("Saved."); }).catch(fail);
  const saveTerm = () => put<Data>("/api/life/school/term", term).then((d) => { show(d); setMsg("Term saved. Check that your courses are still the ones you take."); }).catch(fail);
  const rows = read ?? data.classes;

  return (
    <section className="panel">
      <div className="panel-header"><div><h3 className="panel-title">School timetable and term</h3><p className="panel-sub">Class time is taken out of your free time. Nothing counts as missed before term starts.</p></div></div>
      <label className="field"><span>Open a picture, PDF or Word timetable</span>
        <input type="file" accept=".png,.jpg,.jpeg,.bmp,.pdf,.docx" onChange={(e) => { open(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      <p className="panel-sub">Pictures of tables often read badly.{" "}
        <button type="button" className="btn-ghost" onClick={() => navigator.clipboard.writeText(data.picture_prompt).then(() => setMsg("Prompt copied. Give it to an AI with your picture, then paste the lines below.")).catch(fail)}>Copy a prompt for an AI</button>
      </p>
      <textarea className="input" rows={4} aria-label="Paste your class timetable" placeholder={"Paste your timetable, one class a line:\nMonday 8:00-10:00 Computer Networks"} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="rate-row">
        <button type="button" className="btn-secondary" onClick={check} disabled={!text.trim()}>Read it</button>
        {read && read.length > 0 && <button type="button" className="btn-primary" onClick={() => save(read)}>Save {read.length} classes</button>}
        {msg && <span className="panel-sub" role="status">{msg}</span>}
      </div>
      <ul className="note-list">
        {rows.map((c, i) => (
          <li key={i}>{DAYS[c.weekday]} {c.start}-{c.finish} {c.title}{c.course_id && <small> ({data.courses.find((x) => x.id === c.course_id)?.title})</small>}{" "}
            <button type="button" className="btn-ghost" onClick={() => (read ? setRead(read.filter((_, n) => n !== i)) : save(data.classes.filter((_, n) => n !== i)))}>Remove</button></li>
        ))}
      </ul>
      <div className="rate-row">
        <select className="input" aria-label="Use known term dates" value="" onChange={(e) => { const p = data.presets[Number(e.target.value)]; if (p) setTerm({ name: p.name, start: p.start, finish: p.end }); }}>
          <option value="">Term or semester dates...</option>
          {data.presets.map((p, i) => <option key={p.name} value={i}>{p.name}</option>)}
        </select>
        <label className="field"><span>Starts</span><input className="input" type="date" value={term.start} onChange={(e) => setTerm({ ...term, start: e.target.value })} /></label>
        <label className="field"><span>Ends</span><input className="input" type="date" value={term.finish} onChange={(e) => setTerm({ ...term, finish: e.target.value })} /></label>
        <button type="button" className="btn-secondary" onClick={saveTerm} disabled={!term.start || !term.finish}>Save term</button>
      </div>
    </section>
  );
}
