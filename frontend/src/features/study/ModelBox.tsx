import { useState } from "react";
import { api } from "../../components/api";

type Lesson = { title: string; explanation: string; steps: string[]; sources: string[] };
type Quiz = { question: string; choices: string[]; answer_index: number; why: string; sources: string[] };

/** Lessons and questions written by the configured model. Hidden behind a note when there is none. */
export function ModelBox({ topicId, ready, onRate }: { topicId: number; ready: boolean; onRate: (score: number) => Promise<void> }) {
  const [level, setLevel] = useState("beginner");
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function load<T>(kind: "lesson" | "quiz", set: (v: T) => void) {
    setBusy(true); setErr(null); setPicked(null);
    try { set(await api<T>(`/api/study/${kind}?topic_id=${topicId}&level=${level}`)); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  async function answer(i: number) {
    setPicked(i);
    try { await onRate(i === quiz!.answer_index ? 100 : 0); } catch (e) { setErr((e as Error).message); }
  }

  if (!ready) {
    return (
      <section className="panel">
        <h3 className="panel-title">Model lessons are off</h3>
        <p className="panel-sub">Recall and cards work without one. To switch a model on, set <code>provider</code> in config/models.toml.</p>
      </section>
    );
  }
  return (
    <section className="panel">
      <div className="panel-header"><div><h3 className="panel-title">Ask the model</h3><p className="panel-sub">It can be slow and it can be wrong. Check it against the sources.</p></div></div>
      <div className="rate-row">
        <select className="input level-select" aria-label="Level" value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option>
        </select>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => load<Lesson>("lesson", setLesson)}>Make lesson</button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => load<Quiz>("quiz", setQuiz)}>Quick quiz</button>
      </div>
      {busy && <p className="empty-note">Writing… this can take a few minutes on this laptop.</p>}
      {err && <p className="banner banner-error" role="alert">{err}</p>}
      {quiz && (
        <div className="flashcard">
          <p className="flashcard-q">{quiz.question}</p>
          {quiz.choices.map((c, i) => (
            <button key={i} type="button" className={`input choice ${picked === null ? "" : i === quiz.answer_index ? "right" : i === picked ? "wrong" : ""}`} disabled={picked !== null} onClick={() => answer(i)}>{c}</button>
          ))}
          {picked !== null && <p className="flashcard-a">{quiz.why}</p>}
          <p className="empty-note">Sources: {quiz.sources.join("; ")}</p>
        </div>
      )}
      {lesson && (
        <div>
          <h4 className="material-head">{lesson.title}</h4>
          <p className="card-body">{lesson.explanation}</p>
          <ul className="note-list">{lesson.steps.map((s, i) => <li key={i}>{s}</li>)}</ul>
          <p className="empty-note">Sources: {lesson.sources.join("; ")}</p>
        </div>
      )}
    </section>
  );
}
