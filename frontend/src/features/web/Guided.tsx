import { useMemo, useState } from "react";
import { post } from "../../components/api";
import { Markdown } from "../notes/NoteView";
import { Check } from "./Check";
import { steps as split } from "./questions";

/** A lesson one part at a time, with a check after each part. */
export function Guided({ topicId, body }: { topicId: number; body: string }) {
  const steps = useMemo(() => split(body), [body]);
  const [at, setAt] = useState(0);
  const [results, setResults] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState<string | null>(null);
  if (!steps.length) return <Markdown text={body} />;

  const step = steps[at];
  const answered = Object.values(results);
  const score = answered.length ? Math.round((answered.filter(Boolean).length / answered.length) * 100) : 0;
  const save = () => post("/api/study/attempts", { topic_id: topicId, score, seconds: 0 })
    .then(() => setSaved("Saved. Your next review is scheduled.")).catch((e) => setSaved((e as Error).message));

  return (
    <div>
      <div className="rate-row">
        <button type="button" className="btn-secondary" disabled={at === 0} onClick={() => setAt(at - 1)}>Back</button>
        <button type="button" className="btn-primary" disabled={at === steps.length - 1} onClick={() => setAt(at + 1)}>Next</button>
        <span>Step {at + 1} of {steps.length}: {step.title}</span>
      </div>
      {/* kept mounted so answers stay when you go back */}
      {steps.map((s, i) => (
        <div key={i} hidden={i !== at} className="step-in">
          <Markdown text={s.text} />
          {s.questions.map((q, n) => <Check key={n} question={q} onResult={(right) => setResults((r) => ({ ...r, [`${i}.${n}`]: right }))} />)}
        </div>
      ))}
      {at === steps.length - 1 && answered.length > 0 && (
        <div className="rate-row">
          <span>You got {score}% of {answered.length} checks.</span>
          <button type="button" className="btn-secondary" disabled={!!saved} onClick={save}>Save this score</button>
          {saved && <span role="status">{saved}</span>}
        </div>
      )}
    </div>
  );
}
