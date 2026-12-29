import { useEffect, useState } from "react";
import { api } from "../../components/api";
import { Check } from "../web/Check";
import { steps, type Question } from "../web/questions";

type Text = { kind: string; body: string };

/** Works for any topic: questions made from its saved lessons and answers. */
export function QuickChecks({ topicId }: { topicId: number }) {
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [round, setRound] = useState(0);
  const [at, setAt] = useState(0);
  const [right, setRight] = useState(0);

  useEffect(() => {
    let current = true;
    Promise.all([api<Text[]>(`/api/web/lessons/${topicId}`), api<Text[]>(`/api/notes/${topicId}`)])
      .then(([lessons, notes]) => {
        const texts = [...lessons.filter((l) => l.kind === "article"), ...notes.filter((n) => n.kind === "text")];
        const found = texts.flatMap((t) => steps(t.body).flatMap((s) => s.questions)).filter((q) => q.type !== "recall");
        if (current) { setQuestions(found.sort(() => Math.random() - 0.5).slice(0, 10)); setAt(0); setRight(0); }
      })
      .catch(() => { if (current) setQuestions([]); });
    return () => { current = false; };
  }, [topicId, round]);

  if (!questions) return <p>Loading...</p>;
  if (!questions.length) return <p>Nothing to build checks from yet. Look for lessons on this page, or paste an answer under Saved answers, then press <button type="button" className="btn-ghost" onClick={() => setRound(round + 1)}>Make checks</button></p>;
  return (
    <>
      <p>Question {at + 1} of {questions.length}. {right} right first time.</p>
      <Check key={`${round}.${at}`} question={questions[at]} onResult={(ok) => { if (ok) setRight((r) => r + 1); }} />
      <div className="rate-row">
        {at < questions.length - 1
          ? <button type="button" className="btn-primary" onClick={() => setAt(at + 1)}>Next question</button>
          : <button type="button" className="btn-secondary" onClick={() => setRound(round + 1)}>New set</button>}
      </div>
    </>
  );
}
