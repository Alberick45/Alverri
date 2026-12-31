import { useEffect, useState } from "react";
import { api, post } from "../../components/api";
import { Markdown } from "../notes/NoteView";
import { Guided } from "./Guided";

type Lesson = { id: number; kind: "article" | "qa"; title: string; url: string; site: string; licence: string; question: string; body: string; outdated: boolean };

function Answer({ lesson }: { lesson: Lesson }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Markdown text={lesson.question} />
      {lesson.body ? <button type="button" className="btn-secondary" onClick={() => setOpen(!open)}>{open ? "Hide the answer" : "Try it first, then show the answer"}</button> : <p><small>The page gives no separate answer.</small></p>}
      {open && <div className="step-in"><Markdown text={lesson.body} /></div>}
    </>
  );
}

export function WebLessons({ topicId, search }: { topicId: number; search: string }) {
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const load = () => api<Lesson[]>(`/api/web/lessons/${topicId}`).then(setLessons).catch((e) => setNote(e.message));
  useEffect(() => { void load(); }, [topicId]);

  async function find() {
    setBusy(true); setNote(null);
    try {
      const r = await post<{ added: number }>(`/api/web/lessons/${topicId}/fetch`);
      setNote(r.added ? `Added ${r.added}.` : "Nothing new that clearly matches this topic.");
      await load();
    } catch (e) { setNote((e as Error).message); }
    setBusy(false);
  }
  async function repair() {
    setBusy(true); setNote("Getting the equations…");
    try {
      await post(`/api/web/lessons/${topicId}/repair`);
      await load();
      setNote("Done.");
    } catch (e) { setNote((e as Error).message); }
    setBusy(false);
  }
  const remove = (id: number) => api(`/api/web/lessons/item/${id}`, { method: "DELETE" }).then(load).catch((e) => setNote(e.message));

  return (
    <section className="panel">
      <h3 className="panel-title">Lessons from the web</h3>
      <p className="panel-sub">Found by matching words, so check each fits your course. The button sends this topic and course name to the sites listed on Today.</p>
      <div className="rate-row">
        <button type="button" className="btn-secondary" disabled={busy} onClick={find}>{busy ? "Looking..." : "Look for lessons now"}</button>
        <a className="btn-ghost" href={`https://www.youtube.com/results?search_query=${encodeURIComponent(search)}`} target="_blank" rel="noreferrer">Search videos on YouTube</a>
        {note && <span role="status">{note}</span>}
      </div>
      {lessons.some((l) => l.outdated) && (
        <div className="banner">
          Some of these were saved without their equations.{" "}
          <button type="button" className="btn-primary" disabled={busy} onClick={repair}>Get them again</button>
        </div>
      )}
      {lessons.map((l) => (
        <details key={l.id} className="passage" onToggle={(e) => { if (e.currentTarget.open) setOpen(l.id); }}>
          <summary>{l.site === "YouTube" ? "Video: " : l.kind === "article" ? "Lesson: " : l.url.includes("/wiki/") ? "Practice: " : "Worked question: "}{l.title}</summary>
          <p><small>From <a href={l.url} target="_blank" rel="noreferrer">{l.site}</a>, {l.licence}. Not checked by anyone here.</small></p>
          {l.site === "YouTube" ? <p><a className="btn-secondary" href={l.url} target="_blank" rel="noreferrer">Watch (needs internet)</a> {l.body}</p> : (open === l.id || lessons.length === 1) && (l.kind === "qa" ? <Answer lesson={l} /> : <Guided topicId={topicId} body={l.body} />)}
          <button type="button" className="btn-ghost" onClick={() => remove(l.id)}>Not useful, remove</button>
        </details>
      ))}
    </section>
  );
}
