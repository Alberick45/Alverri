import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../components/api";

type Course = { id: number; title: string; credits: number };
type Subject = { title: string; core: boolean; taking: boolean; credits?: number };
type School = {
  level: string; grade: string; on_break: boolean; grades: Record<string, string[]>; courses: Course[]; chosen: boolean;
  programme: string; programmes: string[]; semester: string; new_semester: boolean; university: string; universities: string[];
  outline_note: string; subjects: Subject[]; checked: boolean; confirmed: boolean; moved_to: string; ask_break: string; added?: number; removed?: number;
};
const put = (path: string, body: unknown) => api<School>(`/api/tree/school/${path}`, { method: "PUT", body: JSON.stringify(body) });

/** Your class brings its own subjects. Where there is no curriculum, such as university, Alverri asks. */
export function MySchool({ onChanged }: { onChanged: () => void }) {
  const [school, setSchool] = useState<School | null>(null);
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const [off, setOff] = useState<number[]>([]);
  const [credits, setCredits] = useState<Record<number, number>>({});
  const [add, setAdd] = useState("");
  const [msg, setMsg] = useState("");
  const [timetable, setTimetable] = useState(true);
  const fail = (e: unknown) => setMsg((e as Error).message);
  useEffect(() => {
    api<School>("/api/tree/school").then(setSchool).catch(fail);
    api<{ classes: unknown[] }>("/api/life/school").then((r) => setTimetable(r.classes.length > 0)).catch(() => undefined);
  }, []);
  if (!school) return null;

  const show = (s: School) => { setSchool(s); setTicks({}); setOff([]); setCredits({}); setMsg(""); };
  const setClass = (level: string, grade: string, programme = school.programme, university = school.university) => put("class", { level, grade, programme, university }).then((s) => { show(s); onChanged(); }).catch(fail);
  const setBreak = (on: boolean, until = "") => put("break", { on, until }).then(show).catch(fail);
  const curriculum = school.subjects.length > 0;
  // before you have chosen, a published list starts with its core courses ticked; after, only your own show
  const choosing = curriculum && !school.chosen;
  const listed = school.subjects.filter((s) => choosing || !s.taking);
  const ticked = (s: Subject) => ticks[s.title] ?? (choosing && s.core);

  function save() {
    if (!school) return;
    const kept = choosing ? [] : school.courses.filter((c) => !off.includes(c.id));
    const picked = school.subjects.filter((s) => (choosing || !s.taking) && ticked(s)).map((s) => (uni ? `${s.title}, ${s.credits || 0}` : s.title));
    put("courses", { keep: kept.map((c) => ({ id: c.id, credits: credits[c.id] ?? c.credits })), add: [...picked, add].join("\n") })
      .then((s) => { show(s); setAdd(""); setMsg("Saved. Everything else is now under research."); onChanged(); }).catch(fail);
  }
  const uni = school.level === "University";

  return (
    <details className="panel" open={!school.grade || (school.subjects.length > 0 && !school.confirmed) || school.new_semester || !!school.moved_to || !!school.ask_break}>
      <summary className="panel-title">My school{school.grade ? `: ${school.grade}` : ": tell Alverri your class"}{school.on_break ? " (on break)" : ""}</summary>
      {school.moved_to && (
        <div className="banner banner-ok">A new school year. Are you now in {school.moved_to}?{" "}
          <button type="button" className="btn-primary" onClick={() => setClass(school.level, school.moved_to)}>Yes</button>{" "}
          <button type="button" className="btn-ghost" onClick={() => setClass(school.level, school.grade)}>No, still {school.grade}</button></div>
      )}
      {school.ask_break && (
        <div className="banner banner-ok">School looks closed until {school.ask_break}. Are you on break?{" "}
          <button type="button" className="btn-primary" onClick={() => setBreak(true, school.ask_break)}>Yes</button>{" "}
          <button type="button" className="btn-ghost" onClick={() => setBreak(false, school.ask_break)}>No</button></div>
      )}
      <div className="rate-row">
        <label className="field"><span>Level</span>
          <select className="input" value={school.level} onChange={(e) => setClass(e.target.value, "")}>{Object.keys(school.grades).map((l) => <option key={l}>{l}</option>)}</select>
        </label>
        <label className="field"><span>{uni ? "Year" : "Class"}</span>
          <select className="input" value={school.grade} onChange={(e) => setClass(school.level, e.target.value)}>
            <option value="">Choose...</option>
            {(school.grades[school.level] || []).map((g) => <option key={g}>{g}</option>)}
          </select>
        </label>
        {school.level === "Senior high" && (
          <label className="field"><span>Programme</span>
            <select className="input" value={school.programme} onChange={(e) => setClass(school.level, school.grade, e.target.value)}>
              <option value="">Choose your programme...</option>
              {school.programmes.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
        )}
        {uni && (
          <label className="field"><span>University</span>
            <input className="input" list="universities" key={school.university} defaultValue={school.university} placeholder="Choose or type it" onBlur={(e) => e.target.value !== school.university && setClass(school.level, school.grade, "", e.target.value)} />
            <datalist id="universities">{school.universities.map((u) => <option key={u} value={u} />)}</datalist>
          </label>
        )}
        {uni && (
          <label className="field"><span>Programme</span>
            <input className="input" list="programmes" key={school.programme} defaultValue={school.programme} placeholder="Choose or type it" onBlur={(e) => e.target.value !== school.programme && setClass(school.level, school.grade, e.target.value)} />
            <datalist id="programmes">{school.programmes.map((p) => <option key={p} value={p} />)}</datalist>
          </label>
        )}
        <label className="check-line"><input type="checkbox" checked={school.on_break} onChange={(e) => setBreak(e.target.checked)} /> I am on break</label>
      </div>
      {school.new_semester && <p className="banner banner-ok">{school.semester === "1" ? "First" : "Second"} semester: add this semester's courses and untick last semester's, then Save.</p>}
      {!timetable && !school.on_break && <p className="panel-sub">No class timetable yet. <Link to="/timetable">Add it</Link></p>}

      {!school.grade && <p className="panel-sub">Choose your class and Alverri shows what it takes.</p>}
      {school.grade && !choosing && school.courses.length > 0 && <>
        <p className="panel-sub">What you take. Untick one and it moves to research.</p>
        <ul className="note-list">
          {school.courses.map((c) => (
            <li key={c.id}>
              <label className="check-line"><input type="checkbox" checked={!off.includes(c.id)} onChange={(e) => setOff(e.target.checked ? off.filter((i) => i !== c.id) : [...off, c.id])} /> {c.title}</label>
              {uni && <>{" "}<input className="input days" type="number" min={0} max={30} aria-label={`Credit hours for ${c.title}`} value={credits[c.id] ?? c.credits} onChange={(e) => setCredits({ ...credits, [c.id]: Number(e.target.value) })} /> <small>credit hours</small></>}
            </li>
          ))}
        </ul>
      </>}
      {school.grade && curriculum && (
        <details open={choosing}>
          <summary>{choosing ? "Tick what you take" : `Add from the list (${listed.length})`}</summary>
          <p className="panel-sub">{uni ? `${school.programme}, ${school.grade}, semester ${school.semester}. ${school.outline_note}` : `Subjects for ${school.grade}${school.checked ? "" : " (not checked against the official curriculum)"}.`}</p>
          <div className="subject-grid">
            {listed.map((s) => <label key={s.title} className="check-line"><input type="checkbox" checked={ticked(s)} onChange={(e) => setTicks({ ...ticks, [s.title]: e.target.checked })} /> {s.title}{s.credits ? ` (${s.credits})` : ""}</label>)}
          </div>
        </details>
      )}
      {uni && (
        <label className="field"><span>Add course lists from a spreadsheet (CSV) made by your research agent</span>
          <input type="file" accept=".csv" onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) api<{ courses: number; programmes: number }>("/api/tree/school/curriculum", { method: "POST", body: file, headers: { "Content-Type": "application/octet-stream" } })
              .then((r) => api<School>("/api/tree/school").then((s) => { show(s); setMsg(`Added ${r.courses} courses for ${r.programmes} programme(s).`); })).catch(fail);
          }} />
        </label>
      )}
      {school.grade && <>
        <textarea className="input" rows={3} aria-label="Anything to add" placeholder={uni ? "Add courses, one a line, with credit hours:\nComputer Networks, 3" : "Add anything else, one a line"} value={add} onChange={(e) => setAdd(e.target.value)} />
        <div className="rate-row">
          <button type="button" className="btn-primary" onClick={save}>Save</button>
          {msg && <span className="panel-sub" role="status">{msg}</span>}
        </div>
      </>}
    </details>
  );
}
