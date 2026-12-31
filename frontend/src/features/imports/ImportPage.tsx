import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { post } from "../../components/api";
import { BrowserHistory } from "./BrowserHistory";
import { TopicReview } from "./TopicReview";
import type { Analysis, TopicDraft } from "./types";

const LIMIT = 500000;

export function ImportPage() {
  const [choice, setChoice] = useState({ ai: "chatgpt", use: "study", scope: "all", topic: "", include_existing: false });
  const [prompt, setPrompt] = useState("");
  const [raw, setRaw] = useState("");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ error?: boolean; text: string } | null>(null);
  const [batch, setBatch] = useState<number | null>(null);

  const fail = (e: unknown) => setMsg({ error: true, text: (e as Error).message });
  const set = (patch: Partial<typeof choice>) => setChoice({ ...choice, ...patch });

  useEffect(() => {
    let current = true;
    post<{ prompt: string }>("/api/imports/prompt", choice).then((r) => { if (current) setPrompt(r.prompt); }).catch(fail);
    return () => { current = false; };
  }, [choice]);

  async function copy() {
    try { await navigator.clipboard.writeText(prompt); setMsg({ text: "Prompt copied. Paste it into your AI chat." }); }
    catch { setMsg({ error: true, text: "Could not copy. Select the text under “See the prompt” instead." }); }
  }
  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    const parts = [raw, ...(await Promise.all(Array.from(files, (f) => f.text())))];
    addText(parts.filter(Boolean).join("\n\n"));
  }
  function addText(text: string) {
    if (text.length > LIMIT) setMsg({ error: true, text: "Only the first 500,000 characters were kept. Import the rest separately." });
    setRaw(text.slice(0, LIMIT));
    setAnalysis(null); // the review must always match the text
  }
  async function run<T>(work: () => Promise<T>) {
    setBusy(true); setMsg(null);
    try { await work(); } catch (e) { fail(e); } finally { setBusy(false); }
  }
  const review = () => run(async () => {
    const r = await post<Analysis>("/api/imports/analyze", { text: raw, use: choice.use });
    setAnalysis(r); setRound((n) => n + 1);
  });
  const apply = (force: boolean) => run(async () => {
    const r = await post<{ status: string; batch_id: number; added_topics: number; updated_topics: number }>("/api/imports/apply", {
      text: raw, topics: analysis!.topics, source_ai: choice.ai, use_type: choice.use, scope: choice.scope, topic_focus: choice.topic, prompt_text: prompt, force,
    });
    if (r.status === "duplicate") setMsg({ text: "This exact import was already added. Nothing changed." });
    else { setBatch(r.batch_id); setAnalysis(null); setRaw(""); setMsg({ text: `Saved: ${r.added_topics} new topics, ${r.updated_topics} updated.` }); }
  });
  const undo = () => run(async () => { await post(`/api/imports/${batch}/undo`); setBatch(null); setMsg({ text: "Last import undone." }); });
  const update = (i: number, patch: Partial<TopicDraft>) => setAnalysis((a) => a && { ...a, topics: a.topics.map((t, n) => (n === i ? { ...t, ...patch } : t)) });

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">Import conversations</h1>
          <p className="page-sub">Copy the prompt, run it in your AI chat, paste the replies back, check them, save.</p>
        </div>
      </header>

      {msg && (
        <div className={`banner ${msg.error ? "banner-error" : "banner-ok"}`} role="status">
          {msg.text}{" "}
          {batch && !msg.error && <><Link to="/tree">Open the tree</Link> <button type="button" className="btn-ghost" onClick={undo} disabled={busy}>Undo this import</button></>}
        </div>
      )}

      <div className="stack">
        <section className="panel">
          <div className="panel-header">
            <div><h3 className="panel-title">1. Get your prompt</h3><p className="panel-sub">Long answers come in parts: type “continue” until it says ALL DONE.</p></div>
            <button className="btn-primary" type="button" onClick={copy}>Copy prompt</button>
          </div>
          <div className="choice-row">
            <label className="field"><span>AI</span><select className="input" value={choice.ai} onChange={(e) => set({ ai: e.target.value })}><option value="chatgpt">ChatGPT</option><option value="claude">Claude</option><option value="gemini">Gemini</option><option value="other">Other</option></select></label>
            <label className="field"><span>Use</span><select className="input" value={choice.use} onChange={(e) => set({ use: e.target.value })}><option value="study">Study</option><option value="research">Research</option><option value="both">Both</option></select></label>
            <label className="field"><span>Scope</span><select className="input" value={choice.scope} onChange={(e) => set({ scope: e.target.value })}><option value="all">All it can access</option><option value="conversation">This conversation</option></select></label>
            <label className="field"><span>Topic focus (optional)</span><input className="input" value={choice.topic} onChange={(e) => set({ topic: e.target.value })} placeholder="Everything" /></label>
          </div>
          <label className="check-line"><input type="checkbox" checked={choice.include_existing} onChange={(e) => set({ include_existing: e.target.checked })} />Include my existing topic names, so it reuses them</label>
          <details className="prompt-preview"><summary>See the prompt</summary><textarea className="input" aria-label="Prompt" value={prompt} readOnly /></details>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div><h3 className="panel-title">2. Paste the replies</h3><p className="panel-sub">All parts together, or load .txt / .md files. An AI can only send what it can actually see.</p></div>
            <span className="pill">{raw.length.toLocaleString()} characters</span>
          </div>
          <textarea className="input paste-box" aria-label="AI replies" value={raw} onChange={(e) => addText(e.target.value)} placeholder="Paste here..." />
          <div className="rate-row">
            <button className="btn-primary" type="button" onClick={review} disabled={busy || !raw.trim()}>{busy ? "Working..." : "Review"}</button>
            <input type="file" accept=".txt,.md,text/plain,text/markdown" multiple aria-label="Load files" onChange={(e) => onFiles(e.target.files)} />
          </div>
        </section>

        {analysis && (
          <section className="panel">
            <div className="panel-header">
              <div><h3 className="panel-title">3. Check and save</h3><p className="panel-sub">{analysis.topics.length} topic{analysis.topics.length === 1 ? "" : "s"}. Saved as “from AI, unchecked”.</p></div>
              {analysis.duplicate_import && <span className="tag recall">Already imported</span>}
            </div>
            {analysis.warnings.length > 0 && <div className="banner banner-error">{analysis.warnings.map((w) => <div key={w}>{w}</div>)}</div>}
            <div className="review-list">
              {analysis.topics.map((t, i) => <TopicReview key={`${round}-${i}`} topic={t} onChange={(p) => update(i, p)} />)}
            </div>
            {analysis.topics.length > 0 && (
              <div className="rate-row">
                <button className="btn-primary" type="button" onClick={() => apply(false)} disabled={busy}>Add to Alverri</button>
                {analysis.duplicate_import && <button className="btn-secondary" type="button" onClick={() => apply(true)} disabled={busy}>Import anyway</button>}
              </div>
            )}
          </section>
        )}
        <BrowserHistory />
      </div>
    </div>
  );
}
