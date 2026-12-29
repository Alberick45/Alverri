import { useState } from "react";
import { Markdown } from "../notes/NoteView";
import type { Question } from "./questions";

/** One question. `onResult` is told once, on the first try, whether it was right. */
export function Check({ question, onResult }: { question: Question; onResult: (right: boolean) => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [done, setDone] = useState<boolean | null>(null);
  const finish = (right: boolean) => { if (done === null) onResult(right); setDone(right); };

  if (question.type === "blank") {
    return (
      <div className="check">
        <strong>Fill the gap</strong>
        <Markdown text={question.prompt} />
        <div className="rate-row">
          {question.options.map((o) => (
            <button key={o} type="button" className={picked.includes(o) ? (o === question.answer ? "btn-primary" : "btn-danger") : "btn-secondary"}
              onClick={() => { setPicked([...picked, o]); if (o === question.answer) finish(picked.length === 0); else if (done === null) onResult(false); if (o !== question.answer) setDone(false); }}>{o}</button>
          ))}
        </div>
        {picked.length > 0 && <p role="status">{picked.includes(question.answer) ? "Right." : "Not that one. Look again above."}</p>}
      </div>
    );
  }

  if (question.type === "order") {
    const left = question.shuffled.filter((s) => !picked.includes(s));
    return (
      <div className="check">
        <strong>Put the steps in order</strong>
        <ol>{picked.map((p) => <li key={p}><Markdown text={p} /></li>)}</ol>
        {left.map((item) => (
          <button key={item} type="button" className="choice passage" onClick={() => {
            const next = [...picked, item];
            setPicked(next);
            if (next.length === question.items.length) finish(next.every((v, i) => v === question.items[i]));
          }}><Markdown text={item} /></button>
        ))}
        {done !== null && (
          <p role="status">{done ? "That is the right order." : "Not quite. "}
            {!done && <button type="button" className="btn-ghost" onClick={() => { setPicked([]); setDone(null); }}>Try again</button>}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="check">
      <strong>Say it in your own words</strong>
      <p>Without looking, explain {question.heading}. Then compare.</p>
      <div className="rate-row">
        <button type="button" className={done === true ? "btn-primary" : "btn-secondary"} onClick={() => finish(true)}>I could explain it</button>
        <button type="button" className={done === false ? "btn-danger" : "btn-secondary"} onClick={() => finish(false)}>Not yet</button>
      </div>
    </div>
  );
}
