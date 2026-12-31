import { Waiting } from "./Waiting";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "motion/react";
import { api, post } from "../../components/api";
import { Attach } from "./Attach";
import { Findings } from "./Findings";
import { Gallery } from "./Gallery";
import { Matches } from "./Matches";
import { Overview, type ResearchTopic } from "./Overview";
import { Helper } from "./Helper";
import { Sources } from "./Sources";
import { VaultDrawer } from "./VaultDrawer";
import type { Board } from "./types";

const TABS = ["Findings", "Sources", "Pictures", "Write", "Get help"] as const;

export function ResearchPage() {
  const [params, setParams] = useSearchParams();
  const topicId = Number(params.get("topicId")) || 0;
  const words = (params.get("q") || "").toLowerCase().split(" ").filter(Boolean);
  const [topics, setTopics] = useState<ResearchTopic[]>([]);
  const [board, setBoard] = useState<Board | null>(null);
  const [text, setText] = useState({ question: "", draft: "" });
  const [newTitle, setNewTitle] = useState("");
  const [vault, setVault] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Findings");
  const [msg, setMsg] = useState<{ error?: boolean; text: string } | null>(null);
  const fail = (e: unknown) => setMsg({ error: true, text: (e as Error).message });

  const loadTopics = useCallback(() => api<ResearchTopic[]>("/api/research/topics").then(setTopics).catch(fail), []);
  const reload = useCallback(async () => { setBoard(await api<Board>(`/api/research/${topicId}`)); }, [topicId]);

  useEffect(() => { loadTopics(); }, [loadTopics]);
  useEffect(() => {
    let current = true;
    setBoard(null); setMsg(null); setTab("Findings");
    if (topicId) api<Board>(`/api/research/${topicId}`).then((b) => { if (current) { setBoard(b); setText({ question: b.question, draft: b.draft }); } }).catch(fail);
    return () => { current = false; };
  }, [topicId]);

  const dirty = !!board && (text.question !== board.question || text.draft !== board.draft);
  async function save() {
    try { await api(`/api/research/${topicId}`, { method: "PUT", body: JSON.stringify(text) }); await reload(); await loadTopics(); setMsg({ text: "Saved." }); }
    catch (e) { fail(e); }
  }
  async function rename() {
    const title = window.prompt("New name for this topic", board!.title)?.trim();
    if (!title || title === board!.title) return;
    try { await api(`/api/tree/topics/${topicId}/title`, { method: "PATCH", body: JSON.stringify({ title }) }); await reload(); await loadTopics(); }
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
      {!topicId && (
        <header className="page-header">
          <div><h1 className="page-title">Research board</h1><p className="page-sub">A question, its sources, what you found, and your draft. Export uses only what you saved.</p></div>
        </header>
      )}
      {!topicId && <Waiting onAdded={() => window.dispatchEvent(new CustomEvent("alverri:plan-changed"))} />}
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
      {!topicId && <Overview topics={topics} onOpen={(id) => setParams({ topicId: String(id) })} />}
      {board && (
        <div className="stack">
          <button type="button" className="btn-ghost back-link" onClick={() => { setParams({}); void loadTopics(); }}>← All research</button>
          <div className="research-head">
            <h2>{board.title} <button type="button" className="btn-ghost rename" onClick={rename}>Rename</button></h2>
            <p>{board.question || "No question yet. Set one on the Write tab."}</p>
          </div>
          {words.length > 0 && (
            <Matches board={board} words={words} source={Number(params.get("source")) || 0} finding={Number(params.get("finding")) || 0}
              onClear={() => setParams({ topicId: String(topicId) })} onChange={reload} onError={fail} />
          )}
          <div className="tabs" role="tablist" aria-label="Parts of this research">
            {TABS.map((t) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} className="tab" onClick={() => setTab(t)}>
                {tab === t && <motion.span layoutId="research-pill" className="tab-pill" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                <span>{t}{t === "Findings" ? ` (${board.findings.length})` : t === "Sources" ? ` (${board.sources.length})` : ""}</span>
              </button>
            ))}
          </div>
          <div className="tab-panel stack" hidden={tab !== "Findings"}>
            <Findings key={board.topic_id} board={board} onChange={reload} onError={fail} />
            <Attach key={`files-${board.topic_id}`} board={board} onChange={reload} onError={fail} />
          </div>
          <div className="tab-panel stack" hidden={tab !== "Sources"}><Sources key={board.topic_id} board={board} onChange={reload} onError={fail} /></div>
          <div className="tab-panel stack" hidden={tab !== "Pictures"}>{tab === "Pictures" && <Gallery board={board} />}</div>
          <div className="tab-panel stack" hidden={tab !== "Write"}>
            <section className="panel">
              <label className="field"><span>Question</span><input className="input" value={text.question} onChange={(e) => setText({ ...text, question: e.target.value })} placeholder="What are you trying to find out?" /></label>
              <label className="field"><span>Draft</span><textarea className="input draft-box" value={text.draft} onChange={(e) => setText({ ...text, draft: e.target.value })} /></label>
              <div className="rate-row">
                <button type="button" className="btn-primary" onClick={save} disabled={!dirty}>{dirty ? "Save question and draft" : "Saved"}</button>
                <a className="btn-secondary" href={`/api/research/${topicId}/export.tex`} download="research.tex">Download .tex</a>
                <a className="btn-secondary" href={`/api/research/${topicId}/export.bib`} download="research.bib">Download .bib</a>
                <span>{board.latex_installed ? "Keep both files in one folder, then run latexmk -pdf research.tex." : "LaTeX is not installed, so the files cannot be compiled here."}</span>
              </div>
            </section>
          </div>
          <div className="tab-panel stack" hidden={tab !== "Get help"}><Helper key={board.topic_id} board={board} question={text.question} draft={text.draft} onChange={reload} onError={fail} /></div>
        </div>
      )}
    </div>
  );
}
