import { useState } from "react";
import { motion } from "motion/react";
import { post } from "../../components/api";
import { pasteKeeping } from "../notes/paste";
import { Reader } from "./Reader";
import { fileUrl, isPicture, type PartProps } from "./types";

export function Findings({ board, onChange, onError }: PartProps) {
  const [text, setText] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [word, setWord] = useState("");
  const [find, setFind] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const path = `/api/research/${board.topic_id}/findings`;

  async function run(work: () => Promise<unknown>) {
    try { await work(); await onChange(); } catch (e) { onError(e); }
  }
  function add(e: React.FormEvent) {
    e.preventDefault();
    run(async () => { await post(path, { text, source_id: sourceId ? Number(sourceId) : null }); setText(""); });
  }
  const known = new Set(board.findings.map((f) => f.text));
  const waiting = board.imported.filter((i) => !known.has(i.finding || i.question));

  // the words that come up in the most findings
  const has = (text: string, k: string) => text.toLowerCase().includes(k);
  const counts = new Map<string, number>();
  board.findings.forEach((f) => f.keywords.forEach((k) => { if (!counts.has(k)) counts.set(k, board.findings.filter((o) => has(o.text, k)).length); }));
  const chips = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 18);
  const wanted = find.trim().toLowerCase();
  const shown = board.findings.filter((f) => (!word || has(f.text, word)) && (!wanted || has(f.text, wanted)));
  const at = shown.findIndex((f) => f.id === open);

  return (
    <section className="stack">
      {board.findings.length > 1 && (
        <div className="finding-tools">
          <input className="input" aria-label="Search these findings" placeholder="Search these findings" value={find} onChange={(e) => setFind(e.target.value)} />
          <div className="chips" aria-label="Filter by keyword">
            {word && !chips.some(([k]) => k === word) && <button type="button" className="chip on" onClick={() => setWord("")}>{word} ✕</button>}
            {chips.map(([k, n]) => <button key={k} type="button" className={`chip${word === k ? " on" : ""}`} aria-pressed={word === k} onClick={() => setWord(word === k ? "" : k)}>{k}<i>{n}</i></button>)}
          </div>
        </div>
      )}
      {!board.findings.length && <p className="empty-note">No findings yet. Paste what you read below, or drop a file in the box below.</p>}
      {!!board.findings.length && !shown.length && <p className="empty-note">Nothing matches. Clear the search or the keyword.</p>}
      <div className="finding-grid">
        {shown.map((f, i) => {
          const source = board.sources.find((s) => s.id === f.source_id);
          return (
            <motion.article key={f.id} className="finding-card" style={{ ["--hue" as string]: (215 + i * 41) % 360 }}
              initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.03 }}>
              <button type="button" className="finding-open" onClick={() => setOpen(f.id)}>
                {f.file && isPicture(f.file) && <img src={fileUrl(f.file)} alt="" loading="lazy" />}
                <strong>{f.title}</strong>
                {f.preview && <span className="finding-preview">{f.preview}</span>}
              </button>
              <div className="finding-meta">
                {f.keywords.slice(0, 3).map((k) => <button key={k} type="button" className="tag" onClick={() => setWord(k)}>{k}</button>)}
                <small>{f.minutes} min · {source ? source.title : "No source yet"}</small>
              </div>
            </motion.article>
          );
        })}
      </div>
      {at >= 0 && (
        <Reader board={board} findings={shown} at={at} onMove={(i) => setOpen(shown[i].id)} onClose={() => setOpen(null)} onChange={onChange} onError={onError} />
      )}
      <details className="panel add-card" open={!board.findings.length}>
        <summary>Write or paste a finding</summary>
        <form className="form" onSubmit={add}>
          <label className="field"><span>New finding</span><textarea className="input" value={text} onPaste={(e) => pasteKeeping(e, text, setText)} onChange={(e) => setText(e.target.value)} required /></label>
          <label className="field"><span>Source</span><select className="input" value={sourceId} onChange={(e) => setSourceId(e.target.value)}><option value="">None yet</option>{board.sources.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
          <button type="submit" className="btn-secondary">Add finding</button>
        </form>
      </details>
      {waiting.length > 0 && (
        <details className="panel add-card" open={!board.findings.length}>
          <summary>From your AI chats, unchecked ({waiting.length})</summary>
          {waiting.map((i) => (
            <div key={i.id} className="board-row">
              <p>{i.finding || i.question}<small>{i.source_text ? `The AI gave: ${i.source_text}` : "No source given"}</small></p>
              <button type="button" className="btn-ghost" onClick={() => run(() => post(path, { text: i.finding || i.question }))}>Keep as finding</button>
            </div>
          ))}
        </details>
      )}
    </section>
  );
}
