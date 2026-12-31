import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, post } from "../../components/api";
import { CourseGuide } from "./CourseGuide";
import { MySchool } from "./MySchool";
import { Files } from "../../components/Files";

type Course = { id: number; title: string; topics: number; questions: number; current: boolean; ready_percent: number; mastery: number | null; weak: { id: number; title: string; mastery: number }[] };
type Question = { id: number; topic_id: number; topic_title: string; question: string; answer: string; source_label: string };
type Score = { id: number; title: string; right: number; asked: number };

export function QuizPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [params] = useSearchParams();
  const [id, setId] = useState(Number(params.get("course")) || 0);
  const [drill, setDrill] = useState<{ again: number; verdict: string } | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [marks, setMarks] = useState<boolean[]>([]);
  const [shown, setShown] = useState(false);
  const [scores, setScores] = useState<Score[] | null>(null);
  const [prompt, setPrompt] = useState("");
  const [pasted, setPasted] = useState("");
  const [msg, setMsg] = useState<{ error?: boolean; text: string } | null>(null);

  const fail = (e: unknown) => setMsg({ error: true, text: (e as Error).message });
  const load = () => api<Course[]>("/api/course-quiz").then(setCourses).catch(fail);
  useEffect(() => { load(); }, []);
  const course = courses.find((c) => c.id === id);
  const now = questions[marks.length];

  function choose(next: number) { setDrill(null); setId(next); setQuestions([]); setMarks([]); setScores(null); setPrompt(""); setPasted(""); setMsg(null); }
  const start = (thorough = false) => api<Question[]>(`/api/course-quiz/${id}?drill=${thorough}`).then((q) => { setQuestions(q); setMarks([]); setShown(false); setScores(null); setMsg(null); setDrill(thorough ? { again: q.length, verdict: "" } : null); }).catch(fail);
  async function mark(right: boolean) {
    const next = [...marks, right];
    setMarks(next); setShown(false);
    // testing until ready: a missed question comes back until you get it
    const queue = drill && !right ? [...questions, questions[marks.length]] : questions;
    setQuestions(queue);
    if (next.length < queue.length) return;
    // only the first try at each question counts towards how ready you are
    const first = drill ? drill.again : queue.length;
    const answers = next.slice(0, first).map((r, i) => ({ topic_id: queue[i].topic_id, right: r }));
    if (drill && course) {
      const percent = Math.round((100 * answers.filter((a) => a.right).length) / first);
      setDrill({ ...drill, verdict: percent >= course.ready_percent ? `Ready: ${percent}% right first time. Look once more the day before.` : `Not yet: ${percent}% right first time. Study the topics below, then test again tomorrow.` });
    }
    try {
      setScores(await post<Score[]>(`/api/course-quiz/${id}/finish`, { answers }));
      setQuestions([]); setMarks([]); load();
    } catch (e) { fail(e); }
  }
  async function copyPrompt() {
    try {
      const r = await api<{ prompt: string }>(`/api/course-quiz/${id}/prompt`);
      setPrompt(r.prompt);
      await navigator.clipboard.writeText(r.prompt).then(() => setMsg({ text: "Prompt copied. Paste it into an AI chat, then bring the reply back here." }));
    } catch (e) { fail(e); }
  }
  const add = () => post<{ added: number; unmatched: number; repeated: number }>(`/api/course-quiz/${id}/questions`, { text: pasted })
    .then((r) => { setPasted(""); setMsg({ text: `Added ${r.added} questions. ${r.unmatched} named a topic that is not in this course, ${r.repeated} were already saved.` }); load(); }).catch(fail);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">My courses</h1>
          <p className="page-sub">What each course involves, and a quiz to find where you are weak.</p>
        </div>
      </header>
      {msg && <div className={`banner ${msg.error ? "banner-error" : "banner-ok"}`} role="status">{msg.text}</div>}
      <div className="stack">
        <MySchool onChanged={() => { choose(0); load(); }} />
        <section className="panel">
          <select className="input" aria-label="Course" value={id} onChange={(e) => choose(Number(e.target.value))}>
            <option value={0}>Open one of yours...</option>
            {courses.filter((c) => c.current).map((c) => <option key={c.id} value={c.id}>{c.title} ({c.questions} questions{c.mastery === null ? "" : `, ${c.mastery}%`})</option>)}
          </select>
          {course && !now && <>
            <div className="rate-row">
              <button type="button" className="btn-primary" onClick={() => start()} disabled={!course.questions}>Start quiz</button>
              <button type="button" className="btn-secondary" onClick={() => start(true)} disabled={!course.questions}>Test me until I am ready</button>
              <button type="button" className="btn-secondary" onClick={copyPrompt} disabled={!course.topics}>Get more questions</button>
              {!course.questions && <span className="panel-sub">No questions yet. Get some first.</span>}
            </div>
            {course.weak.length > 0 && <p className="panel-sub">Weak so far: {course.weak.map((t, i) => <span key={t.id}>{i > 0 && ", "}<Link to={`/study?topicId=${t.id}`}>{t.title} ({t.mastery}%)</Link></span>)}</p>}
          </>}
        </section>

        {now && (
          <section className="panel" aria-label="Question">
            <p className="panel-sub">Question {marks.length + 1} of {questions.length} · {now.topic_title} · {now.source_label}</p>
            <h3 className="panel-title quiz-text">{now.question}</h3>
            {!shown ? <button type="button" className="btn-secondary" onClick={() => setShown(true)}>I have answered: show the model answer</button> : <>
              <p className="quiz-text">{now.answer}</p>
              <div className="rate-row">
                <button type="button" className="btn-primary" onClick={() => mark(true)}>I got it</button>
                <button type="button" className="btn-secondary" onClick={() => mark(false)}>I missed it</button>
              </div>
            </>}
          </section>
        )}

        {scores && (
          <section className="panel">
            <h3 className="panel-title">How it went</h3>
            {drill?.verdict && <p><strong>{drill.verdict}</strong></p>}
            <ul className="note-list">{scores.map((s) => <li key={s.id}>{s.right} of {s.asked}: <Link to={`/study?topicId=${s.id}`}>{s.title}</Link></li>)}</ul>
          </section>
        )}

        {course && !now && <Files courseId={course.id} />}
        {course && !now && <CourseGuide courseId={course.id} />}

        {course && prompt && !now && (
          <section className="panel">
            <details><summary>See the prompt</summary><p className="quiz-text">{prompt}</p></details>
            <textarea className="input" rows={8} aria-label="Paste the reply" placeholder="Paste the AI's reply here" value={pasted} onChange={(e) => setPasted(e.target.value)} />
            <button type="button" className="btn-primary" onClick={add} disabled={!pasted.trim()}>Add questions</button>
          </section>
        )}
      </div>
    </div>
  );
}
