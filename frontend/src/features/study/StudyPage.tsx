import { useEffect, useState } from "react";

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

  useEffect(() => { api<Topic[]>("/api/study/topics").then(setTopics).catch((e) => setErr(e.message)); }, []);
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
              {linked.length === 0 ? <p className="empty-note">No files linked yet. Link files in Knowledge tree &gt; Notes library.</p> : (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {linked.map((r) => <a key={r.id} className="btn-ghost" href={`/api/library/resources/${r.id}/open`} target="_blank" rel="noreferrer">Open {r.title}</a>)}
                </div>
              )}
            </div>
          )}

          {lesson ? (
            <div className="card" style={{ boxShadow: "none", background: "var(--surface-low)", marginBottom: 16 }}>
              <div className="card-label">{lesson.level} lesson</div>
              <h4 className="card-title" style={{ fontSize: 20 }}>{lesson.title}</h4>
              <p className="card-body" style={{ marginBottom: 14 }}>{lesson.explanation}</p>
              <div className="row-list">
                {lesson.steps.map((s, i) => (
                  <div className="row" key={i}><div><div className="row-title">Step {i + 1}</div><div className="row-sub">{s}</div></div></div>
                ))}
              </div>
              <div style={{ marginTop: 14 }}>
                <div className="list-title" style={{ marginBottom: 8 }}>Sources</div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {lesson.sources.map((s, i) => <span key={i} className="parent-chip">{s}</span>)}
                </div>
                {linked.length > 0 && (
                  <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {linked.map((r) => <a key={r.id} className="btn-ghost" href={`/api/library/resources/${r.id}/open`} target="_blank" rel="noreferrer">Open: {r.title}</a>)}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="card" style={{ boxShadow: "none", background: "var(--surface-low)" }}>
              <div className="card-label">No lesson yet</div>
              <h4 className="card-title" style={{ fontSize: 20 }}>Pick a topic to begin</h4>
              <p className="card-body">Alverri will make a short lesson from your linked notes. Every lesson shows its sources.</p>
            </div>
          )}
        </section>

        <div className="stack">
          <section className="panel reveal d2">
            <div className="panel-header"><div><h3 className="panel-title">Quick check</h3><p className="panel-sub">A gentle way to see what stuck.</p></div></div>
            {quiz ? (
              <>
                <p style={{ fontSize: 15, fontWeight: 600, marginBottom: 14, lineHeight: 1.6 }}>{quiz.question}</p>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {quiz.choices.map((opt, i) => {
                    const picked = selected === i;
                    const correct = quiz.answer_index === i;
                    const show = selected !== null;
                    return (
                      <button key={i} type="button" className="input" style={{ textAlign: "left", cursor: "pointer", background: show && correct ? "#ECFDF5" : picked ? "#F7F5FF" : "#fff", borderColor: show && correct ? "#86EFAC" : picked ? "rgba(67,56,202,0.35)" : undefined }} onClick={() => answer(i)} disabled={selected !== null}>
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {result && <p className="empty-note" style={{ marginTop: 14 }}><strong>Result:</strong> {result}</p>}
                {selected !== null && <p className="empty-note"><strong>Why:</strong> {quiz.why}</p>}
                <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {quiz.sources.map((s, i) => <span key={i} className="parent-chip">{s}</span>)}
                </div>
              </>
            ) : (
              <p className="empty-note">Load a quick quiz for the selected topic. A wrong answer brings the topic back sooner.</p>
            )}
          </section>

          <section className="panel reveal d3">
            <div className="panel-header"><div><h3 className="panel-title">Practice</h3><p className="panel-sub">Writing or design practice with a checklist.</p></div></div>
            <div style={{ display: "flex", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
              <button className={`btn-ghost ${practiceKind === "writing" ? "active" : ""}`} type="button" onClick={() => setPracticeKind("writing")}>Writing</button>
              <button className={`btn-ghost ${practiceKind === "design" ? "active" : ""}`} type="button" onClick={() => setPracticeKind("design")}>Design</button>
            </div>
            <div className="row-list">
              {checklist.map((item) => (
                <label className="row" key={item} style={{ cursor: "pointer" }}>
                  <div><div className="row-title">{item}</div></div>
                  <input type="checkbox" checked={!!checks[item]} onChange={(e) => setChecks((p) => ({ ...p, [item]: e.target.checked }))} />
                </label>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
