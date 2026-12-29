import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, post } from "../../components/api";
import { RATINGS } from "../study/types";

type Data = {
  topics: { id: number; title: string; activity: string; pages: { file: string; from: number; to: number }[] }[];
  steps: string[];
  make: { id: string; label: string; where: string; prompt: string }[];
  apps: { name: string; url: string }[];
};

/** Alverri plans the steps; other tools make the material. Nothing leaves this computer until you upload it. */
export function StudyElsewhere({ version, topicId }: { version?: unknown; topicId?: number }) {
  const [data, setData] = useState<Data | null>(null);
  const [off, setOff] = useState<number[]>([]);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [rated, setRated] = useState<Record<number, string>>({});
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    setData(null); setOff([]); setPickedId(null); setRated({}); setNote(null);
    api<Data>(`/api/handoff/pack${topicId ? `?topic_id=${topicId}` : ""}`).then(setData).catch((e) => setNote(e.message));
  }, [version, topicId]);
  if (!data?.topics.length) return note ? <p className="banner banner-error" role="alert">{note}</p> : null;

  const chosen = data.topics.filter((t) => !off.includes(t.id));
  const ids = chosen.map((t) => `topic_id=${t.id}`).join("&");
  const make = data.make.find((m) => m.id === (pickedId ?? data.steps[0])) ?? data.make[0];
  const prompt = make.prompt.replace("{topics}", chosen.map((t) => t.title).join("; "));
  const paged = chosen.filter((t) => t.pages.length > 0);
  const unpaged = chosen.filter((t) => t.pages.length === 0);
  const others = data.make.filter((m) => !data.steps.includes(m.id));

  async function copy() {
    try { await navigator.clipboard.writeText(prompt); setNote("Prompt copied."); }
    catch { setNote("Could not copy. Select the prompt below and copy it by hand."); }
  }
  async function rate(id: number, label: string, score: number) {
    try { await post("/api/study/attempts", { topic_id: id, score }); setRated((r) => ({ ...r, [id]: label })); }
    catch (e) { setNote((e as Error).message); }
  }
  async function copySaveBack() {
    try {
      const r = await post<{ prompt: string }>("/api/imports/prompt", { use: "study", scope: "topic", topic: chosen.map((t) => t.title).join("; ") });
      await navigator.clipboard.writeText(r.prompt); setNote("Copied. Send it in the same chat, then paste the reply into Import conversations.");
    } catch (e) { setNote((e as Error).message); }
  }
  const option = (m: Data["make"][number], number?: number) => (
    <button key={m.id} type="button" className={`course-chip ${make.id === m.id ? "active" : ""}`} aria-pressed={make.id === m.id} onClick={() => { setPickedId(m.id); setNote(null); }}>
      {number ? `${number}. ` : ""}{m.label}
    </button>
  );

  return (
    <section className="panel">
      <div className="panel-header"><div><h3 className="panel-title">Learn it with other tools</h3><p className="panel-sub">A suggested order, with the prompt and documents for each step. You upload them yourself.</p></div></div>
      {note && <p className="banner banner-ok" role="status">{note}</p>}
      {data.topics.length > 1 && (
        <div className="check-list">
          {data.topics.map((t) => (
            <label key={t.id}>
              <input type="checkbox" checked={!off.includes(t.id)} onChange={() => setOff((o) => (o.includes(t.id) ? o.filter((x) => x !== t.id) : [...o, t.id]))} />
              <span>{t.title}</span>
            </label>
          ))}
        </div>
      )}
      {chosen.length > 0 && (
        <>
          <div className="family"><span>Your steps</span>{data.steps.map((id, i) => { const m = data.make.find((x) => x.id === id); return m ? option(m, i + 1) : null; })}</div>
          <div className="family"><span>Or make</span>{others.map((m) => option(m))}</div>

          <div className="list-title">Upload these</div>
          <ul className="note-list">
            {paged.length > 0 && <li><a href={`/api/handoff/pages.pdf?${ids}`} download>today-pages.pdf</a>: {paged.flatMap((t) => t.pages.map((p) => `${p.file} p. ${p.from}-${p.to}`)).join(", ")}</li>}
            <li><a href={`/api/handoff/notes.md?${ids}`} download>today-notes.md</a>: your notes and cards{unpaged.length > 0 && `. ${unpaged.map((t) => t.title).join(", ")} ${unpaged.length > 1 ? "have" : "has"} no PDF pages, so add any slides or handouts you have`}</li>
          </ul>

          <div className="list-title">Then ask for it</div>
          <p className="empty-note">NotebookLM: {make.where}</p>
          <p className="prompt-box">{prompt}</p>
          <div className="rate-row">
            <button type="button" className="btn-primary" onClick={copy}>Copy prompt</button>
            {data.apps.map((a) => <a key={a.name} className="btn-ghost" href={a.url} target="_blank" rel="noreferrer">{a.name}</a>)}
          </div>

          <details className="add-card">
            <summary>Done? Record how well you know it</summary>
            {chosen.map((t) => (
              <div key={t.id} className="board-row">
                <p>{t.title}{rated[t.id] && <small>Recorded: {rated[t.id]}</small>}</p>
                <div className="folder-actions">{RATINGS.map((r) => <button key={r.label} type="button" className="btn-ghost" disabled={!!rated[t.id]} onClick={() => rate(t.id, r.label, r.score)}>{r.label}</button>)}</div>
              </div>
            ))}
            <p className="empty-note">Want to keep what it wrote? Ask it to hand it back, then paste the reply into <Link to="/import">Import conversations</Link>.</p>
            <button type="button" className="btn-secondary" onClick={copySaveBack}>Copy the save-back prompt</button>
          </details>
        </>
      )}
    </section>
  );
}
