import { useState } from "react";
import { api, post } from "../../components/api";
import type { PartProps } from "./types";

export function Findings({ board, onChange, onError }: PartProps) {
  const [text, setText] = useState("");
  const [sourceId, setSourceId] = useState("");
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

  return (
    <section className="panel">
      <div className="panel-header"><div><h3 className="panel-title">Findings</h3><p className="panel-sub">Attach the source a finding came from, so the export cites it.</p></div></div>
      {board.findings.map((f) => {
        const source = board.sources.find((s) => s.id === f.source_id);
        return (
          <div key={f.id} className="board-row">
            <p>{f.text}<small>{source ? source.title : "No source yet"}</small></p>
            <button type="button" className="btn-ghost" onClick={() => run(() => api(`/api/research/findings/${f.id}`, { method: "DELETE" }))}>Remove</button>
          </div>
        );
      })}
      <form className="form" onSubmit={add}>
        <label className="field"><span>New finding</span><textarea className="input" value={text} onChange={(e) => setText(e.target.value)} required /></label>
        <label className="field"><span>Source</span><select className="input" value={sourceId} onChange={(e) => setSourceId(e.target.value)}><option value="">None yet</option>{board.sources.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
        <button type="submit" className="btn-secondary">Add finding</button>
      </form>
      {waiting.length > 0 && (
        <details className="add-card" open={!board.findings.length}>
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
