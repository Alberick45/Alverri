import { useState } from "react";
import { post } from "../../components/api";
import { MaterialView } from "./MaterialView";
import { RATINGS, type Material } from "./types";

/** Recall before reading: write from memory, then compare with the sources and rate yourself. */
export function RecallBox({ material, onRate }: { material: Material; onRate: (score: number) => Promise<void> }) {
  const [text, setText] = useState("");
  const [shown, setShown] = useState(false);
  const [rated, setRated] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const hasMaterial = material.notes.length + material.passages.length > 0;

  async function rate(score: number) {
    setErr(null);
    try {
      if (text.trim()) await post("/api/brain/explanations", { topic_id: material.topic.id, text });
      await onRate(score);
      setRated(true);
    } catch (e) { setErr((e as Error).message); }
  }

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h3 className="panel-title">1. Recall first</h3>
          <p className="panel-sub">Write what you remember, then check it. Trying first makes it stick.</p>
        </div>
      </div>
      <textarea className="input recall-input" aria-label="What you remember" value={text} onChange={(e) => setText(e.target.value)} placeholder={`What do you know about ${material.topic.title}?`} />
      {!shown ? (
        <button type="button" className="btn-primary" onClick={() => setShown(true)}>{text.trim() ? "Check against my material" : "I can't recall yet, show me"}</button>
      ) : (
        <>
          <MaterialView material={material} />
          {hasMaterial && !rated && (
            <div className="rate-row">
              <span>How close were you?</span>
              {RATINGS.map((r) => <button key={r.score} type="button" className="btn-secondary" onClick={() => rate(r.score)}>{r.label}</button>)}
            </div>
          )}
          {rated && <p className="banner banner-ok">Saved.{text.trim() ? " Your explanation is in My brain." : ""}</p>}
        </>
      )}
      {err && <p className="banner banner-error" role="alert">{err}</p>}
    </section>
  );
}
