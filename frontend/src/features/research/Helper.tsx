import { useEffect, useState } from "react";
import { api, post } from "../../components/api";
import type { PartProps } from "./types";
import { pasteKeeping } from "../notes/paste";

type Help = { prompts: { label: string; text: string }[]; searches: { name: string; url: string }[]; guides: { name: string; url: string }[]; apps: { name: string; url: string }[] };

/** Use any AI or search site, then bring the answer back here. */
export function Helper({ board, question, draft, onChange, onError }: PartProps & { question: string; draft: string }) {
  const [help, setHelp] = useState<Help | null>(null);
  const [picked, setPicked] = useState(0);
  const [answer, setAnswer] = useState("");
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => { api<Help>("/api/research/helpers").then(setHelp).catch(onError); }, []);
  if (!help) return null;

  const ask = question.trim() || board.title;
  const prompt = help.prompts[picked].text.replace("{question}", () => ask).replace("{draft}", () => draft);

  async function copy() {
    try { await navigator.clipboard.writeText(prompt); setNote("Prompt copied."); }
    catch { setNote("Could not copy. Select the prompt and copy it by hand."); }
  }
  async function bringBack() {
    try {
      const r = await post<{ sources: number; findings: number }>(`/api/research/${board.topic_id}/answer`, { text: answer });
      setAnswer(""); await onChange();
      setNote(`Added ${r.sources} sources and ${r.findings} findings. Check each source exists before you rely on it.`);
    } catch (e) { onError(e); }
  }
  const links = (items: { name: string; url: string }[], q = "") => items.map((l) => (
    <a key={l.name} className="btn-ghost" href={l.url.replace("{q}", encodeURIComponent(q))} target="_blank" rel="noreferrer">{l.name}</a>
  ));

  return (
    <section className="panel">
      <div className="panel-header"><div><h3 className="panel-title">Get help with this research</h3><p className="panel-sub">Search, ask any AI, then paste what it gave you back here.</p></div></div>
      {note && <p className="banner banner-ok" role="status">{note}</p>}
      <div className="list-title">Search your question</div>
      <div className="rate-row">{links(help.searches, ask)}</div>

      <div className="list-title">Ask an AI</div>
      <div className="family">
        {help.prompts.map((p, i) => <button key={p.label} type="button" className={`course-chip ${picked === i ? "active" : ""}`} aria-pressed={picked === i} onClick={() => { setPicked(i); setNote(null); }}>{p.label}</button>)}
      </div>
      <p className="prompt-box">{prompt}</p>
      <div className="rate-row"><button type="button" className="btn-primary" onClick={copy}>Copy prompt</button>{links(help.apps)}</div>

      <label className="field"><span>Paste the answer back</span><textarea className="input" value={answer} onPaste={(e) => pasteKeeping(e, answer, setAnswer)} onChange={(e) => setAnswer(e.target.value)} placeholder="Paste the whole reply. Its sources, findings and links are picked out." /></label>
      <div className="rate-row"><button type="button" className="btn-secondary" disabled={!answer.trim()} onClick={bringBack}>Add to this board</button></div>

      <details className="add-card">
        <summary>Guides to writing it up</summary>
        <div className="rate-row">{links(help.guides)}</div>
      </details>
    </section>
  );
}
