import { useState } from "react";
import { api, post } from "../../components/api";
import type { PartProps } from "./types";

const EMPTY = { title: "", authors: "", year: "", venue: "", url: "", doi: "" };
const LABELS: Record<keyof typeof EMPTY, string> = { title: "Title", authors: "Authors (separate with ;)", year: "Year", venue: "Journal or venue", url: "Link", doi: "DOI" };

export function Sources({ board, onChange, onError }: PartProps) {
  const [form, setForm] = useState(EMPTY);

  async function run(work: () => Promise<unknown>) {
    try { await work(); await onChange(); } catch (e) { onError(e); }
  }
  function add(e: React.FormEvent) {
    e.preventDefault();
    run(async () => { await post(`/api/research/${board.topic_id}/sources`, form); setForm(EMPTY); });
  }

  return (
    <section className="panel">
      <div className="panel-header"><div><h3 className="panel-title">Sources</h3><p className="panel-sub">Copy the details from the paper or page itself.</p></div></div>
      {board.sources.map((s) => (
        <div key={s.id} className="board-row">
          <p>{s.title}<small>{[s.authors, s.year, s.venue].filter(Boolean).join(" · ")}</small>
            {!!s.unchecked && <small className="unchecked">From AI, not checked. Left out of the export.</small>}
            {/^https?:\/\//i.test(s.url) && <a href={s.url} target="_blank" rel="noreferrer">Open</a>}</p>
          <div className="folder-actions">
            {!!s.unchecked && <button type="button" className="btn-secondary" onClick={() => run(() => api(`/api/research/sources/${s.id}/checked`, { method: "PUT" }))}>It exists, I checked</button>}
            <button type="button" className="btn-ghost" onClick={() => run(() => api(`/api/research/sources/${s.id}`, { method: "DELETE" }))}>Remove</button>
          </div>
        </div>
      ))}
      <details className="add-card" open={!board.sources.length}>
        <summary>Add a source</summary>
        <form className="form" onSubmit={add}>
          {(Object.keys(EMPTY) as (keyof typeof EMPTY)[]).map((key) => (
            <label key={key} className="field"><span>{LABELS[key]}</span><input className="input" value={form[key]} required={key === "title"} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></label>
          ))}
          <button type="submit" className="btn-secondary">Save source</button>
        </form>
      </details>
    </section>
  );
}
