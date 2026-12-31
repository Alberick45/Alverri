import { useEffect, useState } from "react";
import { api } from "../../components/api";
import { Markdown } from "../notes/NoteView";

type Guide = { outline: { title: string; parts: string[] }[]; summary: string; saved_on: string; level: string; levels: string[] };

/** What the course involves: the outline from your topics, and a summary you bring back from an AI. */
export function CourseGuide({ courseId }: { courseId: number }) {
  const [guide, setGuide] = useState<Guide | null>(null);
  const [pasted, setPasted] = useState("");
  const [msg, setMsg] = useState("");
  const fail = (e: unknown) => setMsg((e as Error).message);
  const load = () => api<Guide>(`/api/course-quiz/${courseId}/guide`).then(setGuide).catch(fail);
  useEffect(() => { setGuide(null); setPasted(""); setMsg(""); load(); }, [courseId]);
  if (!guide) return msg ? <div className="banner banner-error">{msg}</div> : null;

  const setLevel = (level: string) => api("/api/course-quiz/level", { method: "PUT", body: JSON.stringify({ level }) }).then(load).catch(fail);
  async function copy() {
    try {
      const r = await api<{ prompt: string }>(`/api/course-quiz/${courseId}/guide/prompt`);
      await navigator.clipboard.writeText(r.prompt);
      setMsg("Prompt copied. Paste it into an AI chat, then paste the reply below.");
    } catch (e) { fail(e); }
  }
  const save = () => api<Guide>(`/api/course-quiz/${courseId}/guide`, { method: "PUT", body: JSON.stringify({ text: pasted }) })
    .then((g) => { setGuide(g); setPasted(""); setMsg("Saved."); }).catch(fail);

  return (
    <section className="panel">
      <div className="panel-header">
        <div><h3 className="panel-title">About this course</h3><p className="panel-sub">{guide.saved_on ? `Summary from an AI, unchecked, saved ${guide.saved_on}.` : "No summary yet."}</p></div>
        <label className="field"><span>Your level</span>
          <select className="input" value={guide.level} onChange={(e) => setLevel(e.target.value)}>{guide.levels.map((l) => <option key={l}>{l}</option>)}</select>
        </label>
      </div>
      {guide.summary && <Markdown text={guide.summary} />}
      {guide.outline.length > 0 && (
        <details><summary>Your topics ({guide.outline.length} main)</summary>
          <ul className="note-list">{guide.outline.map((t, i) => <li key={i}>{t.title}{t.parts.length > 0 && <small>: {t.parts.join(", ")}</small>}</li>)}</ul>
        </details>
      )}
      <div className="rate-row">
        <button type="button" className="btn-secondary" onClick={copy}>{guide.summary ? "Refresh the summary" : "Get a summary"}</button>
        {msg && <span className="panel-sub" role="status">{msg}</span>}
      </div>
      <textarea className="input" rows={4} aria-label="Paste the summary" placeholder="Paste the AI's summary here" value={pasted} onChange={(e) => setPasted(e.target.value)} />
      <button type="button" className="btn-primary" onClick={save} disabled={!pasted.trim()}>Save summary</button>
    </section>
  );
}
