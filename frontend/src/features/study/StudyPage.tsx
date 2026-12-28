import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

type Topic = { id: number; title: string; kind: string; course_title: string | null; mastery?: number | null; next_review_date?: string | null };
type Lesson = { topic_id: number; topic_title: string; level: string; title: string; explanation: string; steps: string[]; sources: string[] };
type Quiz = { topic_id: number; topic_title: string; level: string; question: string; choices: string[]; answer_index: number; why: string; sources: string[] };
type LinkedResource = { id: number; title: string; path_or_url: string };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { headers: { "Content-Type": "application/json", ...(init?.headers || {}) }, ...init });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as any).detail || `Request failed (${res.status})`);
  return body as T;
}

const checklistByKind: Record<string, string[]> = {
  writing: ["Clear main point", "Evidence or example included", "Simple, readable structure", "Checked against sources"],
  design: ["Problem is clear", "User need is named", "One improvement chosen", "Tradeoff noted"],
};

export function StudyPage() {
  const [params] = useSearchParams();
  const [topics, setTopics] = useState<Topic[]>([]);
  const [topicId, setTopicId] = useState<number | "">("");
  const [level, setLevel] = useState("beginner");
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [linked, setLinked] = useState<LinkedResource[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [practiceKind, setPracticeKind] = useState<"writing" | "design">("writing");
  const [checks, setChecks] = useState<Record<string, boolean>>({});

  useEffect(() => { api<Topic[]>("/api/study/topics").then((ts) => { setTopics(ts); const q = params.get("topicId"); if (q && ts.some((t) => String(t.id) === q)) setTopicId(Number(q)); }).catch((e) => setErr(e.message)); }, []);
  useEffect(() => {
    if (!topicId) { setLinked([]); return; }
    api<LinkedResource[]>(`/api/library/topics/${topicId}/resources`).then(setLinked).catch(() => setLinked([]));
  }, [topicId]);

  async function loadLesson(lvl = level) {
    if (!topicId) return;
    setBusy(true); setErr(null); setResult(null); setQuiz(null); setSelected(null);
    try { setLesson(await api<Lesson>(`/api/study/lesson?topic_id=${topicId}&level=${encodeURIComponent(lvl)}`)); setLevel(lvl); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  async function loadQuiz(lvl = level) {
    if (!topicId) return;
    setBusy(true); setErr(null); setResult(null); setSelected(null);
    try { setQuiz(await api<Quiz>(`/api/study/quiz?topic_id=${topicId}&level=${encodeURIComponent(lvl)}`)); setLevel(lvl); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  async function answer(i: number) {
    if (!quiz) return;
    setSelected(i);
    const correct = i === quiz.answer_index;
    const score = correct ? 100 : 0;
    setResult(correct ? "Correct - nice recall." : "Not quite - good to catch it now.");
    try {
      const r = await api<any>("/api/study/attempts", { method: "POST", body: JSON.stringify({ topic_id: quiz.topic_id, score, seconds: 20 }) });
      setResult((prev) => `${prev} Next review: ${r.next_review_date}. Mastery: ${Math.round(r.mastery)}%.`);
    } catch (e: any) { setErr(e.message); }
  }

  const checklist = checklistByKind[practiceKind];

  return (
    <div className="page">
      <header className="page-header reveal">
        <div>
          <div className="page-kicker"><span className="kicker-dot" />Learn, practice, reflect</div>
          <h1 className="page-title">Study room</h1>
          <p className="page-sub">Short lessons and quizzes built from your own notes and trusted sources, with feedback that helps you grow.</p>
        </div>
      </header>

      {err && <div className="banner banner-error reveal" role="status">{err}</div>}

      <div className="today-layout">
        <section className="panel reveal d1">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">A lesson made for you</h3>
              <p className="panel-sub">Clear explanations, right-sized for your level.</p>
            </div>
            <span className="tag learn">Learn</span>
          </div>

          <div className="form" style={{ marginBottom: 16 }}>
            <div className="field-row">
              <label className="field"><span>Topic</span>
                <select className="input" value={topicId} onChange={(e) => setTopicId(e.target.value ? Number(e.target.value) : "")}>
                  <option value="">Choose a topic...</option>
                  {topics.map((t) => <option key={t.id} value={t.id}>{t.title}{t.course_title ? ` (${t.course_title})` : ""}</option>)}
                </select>
              </label>
              <label className="field"><span>Level</span>
                <select className="input" value={level} onChange={(e) => setLevel(e.target.value)}>
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </label>
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button className="btn-primary" type="button" onClick={() => loadLesson(level)} disabled={!topicId || busy}>Make lesson</button>
              <button className="btn-secondary" type="button" onClick={() => loadLesson("beginner")} disabled={!topicId || busy}>Simpler</button>
              <button className="btn-secondary" type="button" onClick={() => loadLesson("advanced")} disabled={!topicId || busy}>Harder</button>
              <button className="btn-ghost" type="button" onClick={() => loadQuiz(level)} disabled={!topicId || busy}>Quick quiz</button>
            </div>
          </div>

          {topicId && (
            <div className="card" style={{ boxShadow: "none", background: "var(--surface-low)", marginBottom: 16 }}>
              <div className="list-title" style={{ marginBottom: 8 }}>Linked files for this topic</div>
              {linked.length === 0 ? <p className="empty-note">No files linked yet. Link files in Library.</p> : (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {linked.map((r) => <a key={r.id} className="btn-ghost" href={`/api/library/resources/${r.id}/open`} target="_blank" rel="noreferrer">Open {r.title}</a>)}
                </div>
              )}
            </div>
          )}

          {!lesson ? <p className="empty-note">Pick a topic and press <strong>Make lesson</strong>.</p> : (
            <div>
              <div className="hero-kicker" style={{ color: "var(--primary)" }}>{lesson.level} - {lesson.topic_title}</div>
              <h2 className="card-title" style={{ fontSize: 26, marginBottom: 12 }}>{lesson.title}</h2>
              <p className="card-body" style={{ marginBottom: 14 }}>{lesson.explanation}</p>
              <div className="list-title" style={{ marginBottom: 8 }}>Steps</div>
              <ul style={{ margin: 0, paddingLeft: 18, color: "var(--ink-muted)", lineHeight: 1.8 }}>
                {lesson.steps.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
              <div className="list-title" style={{ marginTop: 14, marginBottom: 8 }}>Sources</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {lesson.sources.map((s, i) => <span key={i} className="parent-chip" style={{ background: "#fff" }}>{s}</span>)}
              </div>
            </div>
          )}
        </section>

        <div className="stack">
          <section className="panel reveal d2">
            <div className="panel-header"><div><h3 className="panel-title">Quick check</h3><p className="panel-sub">A small question to see what stuck.</p></div><span className="tag recall">Recall</span></div>
            {!quiz ? <p className="empty-note">Load a quiz for the selected topic.</p> : (
              <div>
                <p className="row-title" style={{ marginBottom: 12 }}>{quiz.question}</p>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {quiz.choices.map((c, i) => {
                    const picked = selected === i;
                    const correct = quiz.answer_index === i;
                    const show = selected !== null;
                    return <button key={i} type="button" className="input" style={{ textAlign: "left", cursor: "pointer", borderColor: show && correct ? "#86EFAC" : show && picked ? "#FCA5A5" : undefined, background: show && correct ? "#F0FDF4" : show && picked ? "#FEF2F2" : undefined }} onClick={() => answer(i)} disabled={selected !== null}>{c}</button>;
                  })}
                </div>
                {result && <div className="banner banner-ok" style={{ marginTop: 12, marginBottom: 0 }}>{result} <div style={{ marginTop: 6, fontSize: 13 }}>{quiz.why}</div></div>}
              </div>
            )}
          </section>

          <section className="panel reveal d3">
            <div className="panel-header"><div><h3 className="panel-title">Practice</h3><p className="panel-sub">A quick checklist for real work.</p></div><span className="tag practice">Try</span></div>
            <div className="field" style={{ marginBottom: 10 }}>
              <span>Practice type</span>
              <select className="input" value={practiceKind} onChange={(e) => { setPracticeKind(e.target.value as any); setChecks({}); }}>
                <option value="writing">Writing</option>
                <option value="design">Design</option>
              </select>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {checklist.map((item) => (
                <label key={item} style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 14, color: "var(--ink-muted)" }}>
                  <input type="checkbox" checked={!!checks[item]} onChange={(e) => setChecks((p) => ({ ...p, [item]: e.target.checked }))} />
                  <span>{item}</span>
                </label>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
