import { useState } from "react";
import type { TopicDraft } from "./types";

/** A note can span several lines: indented lines and ``` blocks belong to the note above. */
function toNotes(text: string) {
  const notes: string[] = [];
  let fenced = false;
  for (const line of text.split("\n")) {
    const isFence = line.trim().startsWith("```");
    if (notes.length && (fenced || isFence || line.startsWith("  "))) notes[notes.length - 1] += "\n" + line;
    else if (line.trim()) notes.push(line);
    if (isFence) fenced = !fenced;
  }
  return notes;
}

const split = (line: string) => line.split("|").map((s) => s.trim());

/** Text box that keeps exactly what you type and reports the parsed value. */
function Lines({ label, initial, onText }: { label: string; initial: string; onText: (text: string) => void }) {
  const [text, setText] = useState(initial);
  return (
    <label className="field"><span>{label}</span>
      <textarea className="input review-text" value={text} onChange={(e) => { setText(e.target.value); onText(e.target.value); }} />
    </label>
  );
}

export function TopicReview({ topic: t, onChange }: { topic: TopicDraft; onChange: (patch: Partial<TopicDraft>) => void }) {
  const [open, setOpen] = useState(false);
  const rows = (text: string) => text.split("\n").filter((l) => l.trim()).map(split);
  const lower = t.existing_title?.toLowerCase();
  const merged = lower === t.merge_into.toLowerCase();

  return (
    <div className={`review-card ${t.include ? "" : "skipped"}`}>
      <div className="review-head">
        <label><input type="checkbox" checked={t.include} onChange={(e) => onChange({ include: e.target.checked })} /><strong>{t.name}</strong></label>
        <span className={`tag ${t.action === "new" ? "practice" : t.action === "update" ? "learn" : "recall"}`}>{t.action === "duplicate" ? "Possible duplicate" : t.action === "update" ? "Adds to existing" : "New"}</span>
        {t.cut_off && <span className="tag recall">Cut off</span>}
        <span className="review-counts">Notes: {t.notes.length} · Cards: {t.questions.length} · Links: {t.links.length}</span>
        <button type="button" className="btn-ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Close" : "Check / edit"}</button>
      </div>
      {t.action === "duplicate" && t.existing_title && (
        <div className="review-dup">
          Looks like your topic “{t.existing_title}”.
          <button type="button" className="btn-secondary" aria-pressed={merged} onClick={() => onChange({ merge_into: merged ? t.name : t.existing_title! })}>{merged ? "Merging — keep separate instead" : "Merge into it"}</button>
        </div>
      )}
      {open && (
        <div className="review-body">
          <div className="field-row">
            <label className="field"><span>Save as</span><input className="input" value={t.merge_into} onChange={(e) => onChange({ merge_into: e.target.value })} /></label>
            <label className="field"><span>Level</span><select className="input" value={t.level} onChange={(e) => onChange({ level: e.target.value })}><option value="beginner">Beginner</option><option value="developing">Developing</option><option value="confident">Confident</option></select></label>
          </div>
          <Lines label="Parent topics (comma separated)" initial={t.parents.join(", ")} onText={(v) => onChange({ parents: v.split(",").map((s) => s.trim()).filter(Boolean) })} />
          <Lines label="Summary" initial={t.summary} onText={(summary) => onChange({ summary })} />
          <Lines label="Notes (one per line; indent to continue a note)" initial={t.notes.join("\n")} onText={(v) => onChange({ notes: toNotes(v) })} />
          <Lines label="Cards (question | answer)" initial={t.questions.map((q) => `${q.question} | ${q.answer}`).join("\n")} onText={(v) => onChange({ questions: rows(v).map(([question, ...a]) => ({ question, answer: a.join(" | ") })) })} />
          <Lines label="Links (url | why)" initial={t.links.map((l) => `${l.url} | ${l.why}`).join("\n")} onText={(v) => onChange({ links: rows(v).map(([url, ...why]) => ({ url, why: why.join(" | ") })) })} />
          <Lines label="Research (question | finding | source)" initial={t.research.map((r) => `${r.question} | ${r.finding} | ${r.source}`).join("\n")} onText={(v) => onChange({ research: rows(v).map(([question, finding = "", ...s]) => ({ question, finding, source: s.join(" | ") })) })} />
        </div>
      )}
    </div>
  );
}
