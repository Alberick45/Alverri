import { useState } from "react";
import { api, post } from "../../components/api";
import { fileUrl, type PartProps, type Source } from "./types";

const EMPTY = { title: "", authors: "", year: "", venue: "", url: "", doi: "" };
const LABELS: Record<keyof typeof EMPTY, string> = { title: "Title", authors: "Authors (separate with ;)", year: "Year", venue: "Journal or venue", url: "Link", doi: "DOI" };
const isLink = (s: Source) => /^https?:\/\//i.test(s.url);
const site = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };

export function Sources({ board, onChange, onError }: PartProps) {
  const [form, setForm] = useState(EMPTY);
  const [progress, setProgress] = useState("");
  const [edit, setEdit] = useState<(typeof EMPTY & { id: number }) | null>(null);
  const missing = board.sources.filter((s) => isLink(s) && !s.preview);

  async function run(work: () => Promise<unknown>) {
    try { await work(); await onChange(); } catch (e) { onError(e); }
  }
  function add(e: React.FormEvent) {
    e.preventDefault();
    run(async () => { await post(`/api/research/${board.topic_id}/sources`, form); setForm(EMPTY); });
  }
  function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    const { id, ...data } = edit!;
    run(async () => { await api(`/api/research/sources/${id}`, { method: "PUT", body: JSON.stringify(data) }); setEdit(null); });
  }
  const fields = (value: typeof EMPTY, set: (v: typeof EMPTY) => void) => (Object.keys(EMPTY) as (keyof typeof EMPTY)[]).map((key) => (
    <label key={key} className="field"><span>{LABELS[key]}</span><input className="input" value={value[key]} required={key === "title"} onChange={(e) => set({ ...value, [key]: e.target.value })} /></label>
  ));
  async function preview() {
    let failed = 0;
    for (const [i, s] of missing.entries()) {
      setProgress(`Reading link ${i + 1} of ${missing.length}…`);
      try { await post(`/api/research/sources/${s.id}/preview`, {}); } catch { failed += 1; }
    }
    setProgress(failed ? `${failed} page${failed > 1 ? "s" : ""} could not be read. Some sites refuse, or you may be offline.` : "");
    await onChange().catch(onError);
  }

  return (
    <section className="stack">
      {(missing.length > 0 || progress) && (
        <div className="rate-row">
          <button type="button" className="btn-secondary" disabled={progress.startsWith("Reading")} onClick={preview}>Get titles and pictures ({missing.length})</button>
          <span role="status">{progress || "Visits each link once over the internet and keeps what it finds on your computer."}</span>
        </div>
      )}
      {!board.sources.length && <p className="empty-note">No sources yet. Add one below, or paste a link on the Findings tab.</p>}
      <div className="source-grid">
        {board.sources.map((s) => (
          edit?.id === s.id ? (
            <form key={s.id} className="source-card source-edit form" onSubmit={saveEdit}>
              {fields(edit, (v) => setEdit({ ...v, id: s.id }))}
              <div className="folder-actions"><button type="submit" className="btn-primary">Save</button><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button></div>
            </form>
          ) : (
          <article key={s.id} className="source-card">
            {s.preview?.image
              ? <img src={fileUrl(s.preview.image)} alt="" loading="lazy" />
              : <div className="source-blank" aria-hidden="true">{(site(s.url) || s.title).slice(0, 1).toUpperCase()}</div>}
            <div className="source-text">
              <strong>{s.preview?.title || s.title}</strong>
              <small>{[site(s.url), s.authors, s.year, s.venue].filter(Boolean).join(" · ")}</small>
              {s.preview?.about && <p>{s.preview.about}</p>}
              {!!s.unchecked && <small className="unchecked">From AI, not checked. Left out of the export.</small>}
              <div className="folder-actions">
                {isLink(s) && <a className="btn-secondary" href={s.url} target="_blank" rel="noreferrer">Open</a>}
                {!!s.unchecked && <button type="button" className="btn-secondary" onClick={() => run(() => api(`/api/research/sources/${s.id}/checked`, { method: "PUT" }))}>It exists, I checked</button>}
                <button type="button" className="btn-ghost" onClick={() => setEdit({ id: s.id, title: s.title, authors: s.authors, year: s.year, venue: s.venue, url: s.url, doi: s.doi })}>Edit</button>
                <button type="button" className="btn-ghost" onClick={() => run(() => api(`/api/research/sources/${s.id}`, { method: "DELETE" }))}>Remove</button>
              </div>
            </div>
          </article>
          )
        ))}
      </div>
      <details className="panel add-card" open={!board.sources.length}>
        <summary>Add a source</summary>
        <form className="form" onSubmit={add}>
          {fields(form, setForm)}
          <button type="submit" className="btn-secondary">Save source</button>
        </form>
      </details>
    </section>
  );
}
