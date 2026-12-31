import { useState } from "react";
import { api, post } from "../../components/api";
import type { Card } from "./types";

/** Copy a prompt for this topic, paste the reply, and the questions become cards. */
export function AskAI({ topicId, onAdded }: { topicId: number; onAdded: (cards: Card[]) => void }) {
  const [prompt, setPrompt] = useState("");
  const [pasted, setPasted] = useState("");
  const [msg, setMsg] = useState("");
  const fail = (e: unknown) => setMsg((e as Error).message);
  const get = () => api<{ prompt: string }>(`/api/study/prompt/${topicId}`).then((r) => {
    setPrompt(r.prompt);
    return navigator.clipboard.writeText(r.prompt).then(() => setMsg("Prompt copied. Paste it into an AI chat, then paste the reply below."));
  }).catch(fail);
  const add = () => post<Card[]>(`/api/study/prompt/${topicId}`, { text: pasted })
    .then((cards) => { setPasted(""); setMsg(`Added ${cards.length} cards.`); onAdded(cards); }).catch(fail);

  return (
    <section className="panel">
      <div className="panel-header"><div><h3 className="panel-title">Get questions from an AI</h3><p className="panel-sub">{msg || "The replies are saved as cards, marked unchecked."}</p></div>
        <button type="button" className="btn-secondary" onClick={get}>Copy prompt</button></div>
      {prompt && <>
        <details className="fold"><summary>See the prompt</summary><p className="quiz-text">{prompt}</p></details>
        <textarea className="input" rows={5} aria-label="Paste the AI's reply" placeholder="Paste the reply here" value={pasted} onChange={(e) => setPasted(e.target.value)} />
        <button type="button" className="btn-primary" onClick={add} disabled={!pasted.trim()}>Add as cards</button>
      </>}
    </section>
  );
}
