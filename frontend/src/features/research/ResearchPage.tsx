import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, post } from "../../components/api";
import { Findings } from "./Findings";
import { Helper } from "./Helper";
import { Sources } from "./Sources";
import { VaultDrawer } from "./VaultDrawer";
import type { Board } from "./types";

export function ResearchPage() {
  const [params, setParams] = useSearchParams();
  const topicId = Number(params.get("topicId")) || 0;
  const [topics, setTopics] = useState<{ id: number; title: string }[]>([]);
  const [board, setBoard] = useState<Board | null>(null);
  const [text, setText] = useState({ question: "", draft: "" });
  const [newTitle, setNewTitle] = useState("");
  const [vault, setVault] = useState(false);
  const [msg, setMsg] = useState<{ error?: boolean; text: string } | null>(null);
  const fail = (e: unknown) => setMsg({ error: true, text: (e as Error).message });

  const loadTopics = useCallback(() => api<{ id: number; title: string }[]>("/api/research/topics").then(setTopics).catch(fail), []);
  const reload = useCallback(async () => { setBoard(await api<Board>(`/api/research/${topicId}`)); }, [topicId]);

  useEffect(() => { loadTopics(); }, [loadTopics]);
  useEffect(() => {
    let current = true;
    setBoard(null); setMsg(null);
    if (topicId) api<Board>(`/api/research/${topicId}`).then((b) => { if (current) { setBoard(b); setText({ question: b.question, draft: b.draft }); } }).catch(fail);
    return () => { current = false; };
  }, [topicId]);

  const dirty = !!board && (text.question !== board.question || text.draft !== board.draft);
  async function save() {
    try { await api(`/api/research/${topicId}`, { method: "PUT", body: JSON.stringify(text) }); await reload(); await loadTopics(); setMsg({ text: "Saved." }); }
    catch (e) { fail(e); }
  }
  async function create(e: React.FormEvent) {
    e.preventDefault();
    try {
      const t = await post<{ id: number }>("/api/tree/topics", { title: newTitle, kind: "research" });
      setNewTitle(""); await loadTopics(); setParams({ topicId: String(t.id) });
    } catch (x) { fail(x); }
  }

  return (
    <div className="page">
      <header className="page-header">
        <div><h1 className="page-title">Research board</h1><p className="page-sub">A question, its sources, what you found, and your draft. Export uses only what you saved.</p></div>
      </header>
      {msg && <div className={`banner ${msg.error ? "banner-error" : "banner-ok"}`} role="status">{msg.text}</div>}
      <div className="study-bar">
        <select className="input" aria-label="Research topic" value={topicId || ""} onChange={(e) => setParams(e.target.value ? { topicId: e.target.value } : {})}>
          <option value="">Choose a research topic...</option>
          {topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
        </select>
        <form className="rate-row new-topic" onSubmit={create}>
          <input className="input task-input" aria-label="New research topic" placeholder="Or start a new one" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} required />
          <button type="submit" className="btn-secondary">Start</button>
        </form>
        <button type="button" className="btn-ghost" onClick={() => setVault(true)}>Import from Research Vault</button>
      </div>
      {vault && <VaultDrawer onClose={() => setVault(false)} onAdded={async (text) => { setVault(false); setMsg({ text }); await loadTopics(); if (topicId) await reload(); }} />}
      {board && (
        <div className="stack">
          <section className="panel">
            <label className="field"><span>Question</span><input className="input" value={text.question} onChange={(e) => setText({ ...text, question: e.target.value })} placeholder="What are you trying to find out?" /></label>
          </section>
          <Helper key={board.topic_id} board={board} question={text.question} draft={text.draft} onChange={reload} onError={fail} />
          <div className="today-layout">
            <Findings board={board} onChange={reload} onError={fail} />
            <Sources board={board} onChange={reload} onError={fail} />
          </div>
          <section className="panel">
            <label className="field"><span>Draft</span><textarea className="input draft-box" value={text.draft} onChange={(e) => setText({ ...text, draft: e.target.value })} /></label>
            <div className="rate-row">
              <button type="button" className="btn-primary" onClick={save} disabled={!dirty}>{dirty ? "Save question and draft" : "Saved"}</button>
              <a className="btn-secondary" href={`/api/research/${topicId}/export.tex`} download="research.tex">Download .tex</a>
              <a className="btn-secondary" href={`/api/research/${topicId}/export.bib`} download="research.bib">Download .bib</a>
              <span>{board.latex_installed ? "Keep both files in one folder, then run latexmk -pdf research.tex." : "LaTeX is not installed, so the files cannot be compiled here."}</span>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
