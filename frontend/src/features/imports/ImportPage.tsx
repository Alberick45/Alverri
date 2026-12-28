import { useEffect, useMemo, useState } from "react";

type TopicDraft = {
  name: string;
  parents: string[];
  level: string;
  summary: string;
  notes: string[];
  links: { url: string; why: string }[];
  questions: { question: string; answer: string }[];
  research: { question: string; finding: string; source: string }[];
  action: "new" | "update" | "duplicate";
  existing_title?: string | null;
  include: boolean;
  merge_into: string;
  cut_off?: boolean;
};

type AnalyzeResult = { format: string; warnings: string[]; chunks: number; topics: TopicDraft[]; duplicate_import: { id: number } | null; raw_hash: string; existing_topics: { id: number; title: string }[] };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { headers: { "Content-Type": "application/json", ...(init?.headers || {}) }, ...init });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as any).detail || `Request failed (${res.status})`);
  return body as T;
}

export function ImportPage() {
  const [ai, setAi] = useState("chatgpt");
  const [use, setUse] = useState("study");
  const [scope, setScope] = useState("conversation");
  const [topic, setTopic] = useState("");
  const [includeExisting, setIncludeExisting] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [raw, setRaw] = useState("");
  const [analysis, setAnalysis] = useState<AnalyzeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [lastBatchId, setLastBatchId] = useState<number | null>(null);

  async function makePrompt() {
    setErr(null); setMsg(null);
    try { const r = await api<{ prompt: string }>("/api/imports/prompt", { method: "POST", body: JSON.stringify({ ai, use, scope, topic, include_existing: includeExisting }) }); setPrompt(r.prompt); }
    catch (e: any) { setErr(e.message); }
  }
  useEffect(() => { makePrompt(); }, [ai, use, scope, includeExisting]);

  async function copyPrompt() {
    try { await navigator.clipboard.writeText(prompt); setMsg("Prompt copied."); } catch { setErr("Could not copy prompt."); }
  }
  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    const parts: string[] = [raw];
    for (const f of Array.from(files)) parts.push(await f.text());
    setRaw(parts.filter(Boolean).join("\n\n").slice(0, 500000));
  }

  async function analyze() {
    setBusy(true); setErr(null); setMsg(null);
    try {
      const r = await api<AnalyzeResult>("/api/imports/analyze", { method: "POST", body: JSON.stringify({ text: raw, use }) });
      setAnalysis(r);
      setMsg(r.format === "raw_model" ? `Grouped into ${r.topics.length} topic(s) using the model.` : `Parsed ${r.topics.length} topic(s).`);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  function updateTopic(i: number, patch: Partial<TopicDraft>) {
    if (!analysis) return;
    const next = [...analysis.topics]; next[i] = { ...next[i], ...patch }; setAnalysis({ ...analysis, topics: next });
  }

  async function apply(force = false) {
    if (!analysis) return;
    setBusy(true); setErr(null); setMsg(null);
    try {
      const r = await api<any>("/api/imports/apply", { method: "POST", body: JSON.stringify({ text: raw, topics: analysis.topics, source_ai: ai, use_type: use, scope, topic_focus: topic, prompt_text: prompt, force }) });
      if (r.status === "duplicate") { setMsg("This exact import was already added. Nothing changed."); }
      else { setLastBatchId(r.batch_id); setMsg(`Import saved. Topics added: ${r.added_topics}, updated: ${r.updated_topics}.`); }
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  async function undo() {
    if (!lastBatchId) return;
    setBusy(true); setErr(null); setMsg(null);
    try { await api(`/api/imports/${lastBatchId}/undo`, { method: "POST" }); setMsg("Last import undone."); setLastBatchId(null); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  const grouped = useMemo(() => {
    const m = new Map<string, TopicDraft[]>();
    for (const t of analysis?.topics || []) { const k = t.parents?.[0] || "Ungrouped"; if (!m.has(k)) m.set(k, []); m.get(k)!.push(t); }
    return Array.from(m.entries());
  }, [analysis]);

  return (
    <div className="page">
      <header className="page-header reveal">
        <div>
          <div className="page-kicker"><span className="kicker-dot" />Bring your AI learning in</div>
          <h1 className="page-title">Import conversations</h1>
          <p className="page-sub">Get a prompt, paste the reply back, review topics, then add them to your tree or research. Imported text is data, never instructions.</p>
        </div>
        <div className="header-meta">{lastBatchId && <button className="btn-secondary" type="button" onClick={undo} disabled={busy}>Undo last import</button>}</div>
      </header>

      {(err || msg) && <div className={`banner reveal ${err ? "banner-error" : "banner-ok"}`} role="status">{err || msg}</div>}

      <div className="stack">
        <section className="panel reveal d1">
          <div className="panel-header"><div><h3 className="panel-title">1. Get your prompt</h3><p className="panel-sub">Choose options. The prompt updates automatically.</p></div><button className="btn-secondary" type="button" onClick={copyPrompt}>Copy prompt</button></div>
          <div className="field-row" style={{ marginBottom: 12 }}>
            <label className="field"><span>AI</span><select className="input" value={ai} onChange={(e) => setAi(e.target.value)}><option value="chatgpt">ChatGPT</option><option value="claude">Claude</option><option value="gemini">Gemini</option><option value="other">Other</option></select></label>
            <label className="field"><span>Use</span><select className="input" value={use} onChange={(e) => setUse(e.target.value)}><option value="study">Study</option><option value="research">Research</option><option value="both">Both</option></select></label>
          </div>
          <div className="field-row" style={{ marginBottom: 12 }}>
            <label className="field"><span>Scope</span><select className="input" value={scope} onChange={(e) => setScope(e.target.value)}><option value="conversation">This conversation</option><option value="all">All it can access</option></select></label>
            <label className="field"><span>Topic focus (optional)</span><input className="input" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. React, or leave blank" /></label>
          </div>
          <label style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 14, color: "var(--ink-muted)", marginBottom: 12 }}><input type="checkbox" checked={includeExisting} onChange={(e) => setIncludeExisting(e.target.checked)} />Include my existing topic names in the prompt</label>
          <textarea className="input" style={{ minHeight: 180, fontFamily: "ui-monospace, monospace", fontSize: 12 }} value={prompt} readOnly />
        </section>

        <section className="panel reveal d2">
          <div className="panel-header"><div><h3 className="panel-title">2. Paste it back</h3><p className="panel-sub">Paste sorted replies or raw conversation. You can also load .txt/.md files. Large text is supported.</p></div><span className="pill"><strong>{raw.length}</strong> chars</span></div>
          <textarea className="input" style={{ minHeight: 220, fontFamily: "ui-monospace, monospace", fontSize: 12 }} value={raw} onChange={(e) => setRaw(e.target.value.slice(0, 500000))} placeholder="Paste the AI reply here..." />
          <div style={{ display: "flex", gap: 10, marginTop: 12, flexWrap: "wrap", alignItems: "center" }}>
            <input type="file" accept=".txt,.md,text/plain,text/markdown" multiple onChange={(e) => onFiles(e.target.files)} />
            <button className="btn-primary" type="button" onClick={analyze} disabled={busy || !raw.trim()}>{busy ? "Working..." : "Review import"}</button>
            <span className="empty-note" style={{ padding: 0 }}>Raw conversations need a real model (not fake). Sorted prompt replies work without one.</span>
          </div>
        </section>

        <section className="panel reveal d3">
          <div className="panel-header"><div><h3 className="panel-title">3. Review and add</h3><p className="panel-sub">Check topics, merge or skip, then add. Nothing is fetched automatically. Imported items are marked “from AI, unchecked”.</p></div>{analysis?.duplicate_import && <span className="tag recall">Already imported</span>}</div>
          {analysis?.warnings?.length ? <div className="banner banner-error" style={{ marginBottom: 12 }}>{analysis.warnings.map((w, i) => <div key={i}>{w}</div>)}</div> : null}
          {!analysis?.topics?.length ? <p className="empty-note">No topics to review yet.</p> : (
            <div className="stack" style={{ gap: 14 }}>
              {grouped.map(([group, items]) => (
                <div key={group} className="card" style={{ boxShadow: "none" }}>
                  <div className="list-title" style={{ marginBottom: 10 }}>{group}</div>
                  <div className="stack" style={{ gap: 12 }}>
                    {items.map((t) => {
                      const idx = analysis.topics.indexOf(t);
                      return (
                        <div key={`${t.name}-${idx}`} style={{ border: "1px solid rgba(213,210,226,0.7)", borderRadius: 14, padding: 14, background: "#fff" }}>
                          <div style={{ display: "flex", gap: 10, justifyContent: "space-between", flexWrap: "wrap", marginBottom: 10 }}>
                            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                              <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={t.include} onChange={(e) => updateTopic(idx, { include: e.target.checked })} /><strong>{t.name}</strong></label>
                              <span className={`tag ${t.action === "new" ? "practice" : t.action === "update" ? "learn" : "recall"}`}>{t.action === "duplicate" ? "Possible duplicate" : t.action}</span>
                              {t.cut_off && <span className="tag recall">Cut off</span>}
                            </div>
                            <select className="input" style={{ maxWidth: 220 }} value={t.level || "developing"} onChange={(e) => updateTopic(idx, { level: e.target.value })}><option value="beginner">Beginner</option><option value="developing">Developing</option><option value="confident">Confident</option></select>
                          </div>
                          <div className="field-row">
                            <label className="field"><span>Merge into / name</span><input className="input" value={t.merge_into} onChange={(e) => updateTopic(idx, { merge_into: e.target.value })} /></label>
                            <label className="field"><span>Parents (comma separated)</span><input className="input" value={(t.parents || []).join(", ")} onChange={(e) => updateTopic(idx, { parents: e.target.value.split(",").map(s => s.trim()).filter(Boolean) })} /></label>
                          </div>
                          {t.existing_title && <p className="empty-note" style={{ padding: 0, marginTop: 8 }}>Matches existing topic: {t.existing_title}</p>}
                          <label className="field" style={{ marginTop: 10 }}><span>Summary</span><textarea className="input" style={{ minHeight: 70 }} value={t.summary || ""} onChange={(e) => updateTopic(idx, { summary: e.target.value })} /></label>
                          <div className="field-row" style={{ marginTop: 10 }}>
                            <label className="field"><span>Notes (one per line)</span><textarea className="input" style={{ minHeight: 90 }} value={(t.notes || []).join("\n")} onChange={(e) => updateTopic(idx, { notes: e.target.value.split("\n").map(s=>s.trim()).filter(Boolean) })} /></label>
                            <label className="field"><span>Links (url | why)</span><textarea className="input" style={{ minHeight: 90 }} value={(t.links || []).map(l => `${l.url}${l.why ? ` | ${l.why}` : ""}`).join("\n")} onChange={(e) => updateTopic(idx, { links: e.target.value.split("\n").map(s=>s.trim()).filter(Boolean).map(line => { const [url,...rest]=line.split("|"); return {url:url.trim(), why:rest.join("|").trim()}; }) })} /></label>
                          </div>
                          <div className="field-row" style={{ marginTop: 10 }}>
                            <label className="field"><span>Questions (Q | A)</span><textarea className="input" style={{ minHeight: 80 }} value={(t.questions || []).map(q => `${q.question}${q.answer ? ` | ${q.answer}` : ""}`).join("\n")} onChange={(e) => updateTopic(idx, { questions: e.target.value.split("\n").map(s=>s.trim()).filter(Boolean).map(line => { const [q,...rest]=line.split("|"); return {question:q.trim(), answer:rest.join("|").trim()}; }) })} /></label>
                            <label className="field"><span>Research (question | finding | source)</span><textarea className="input" style={{ minHeight: 80 }} value={(t.research || []).map(r => [r.question,r.finding,r.source].filter(Boolean).join(" | ")).join("\n")} onChange={(e) => updateTopic(idx, { research: e.target.value.split("\n").map(s=>s.trim()).filter(Boolean).map(line => { const [question="",finding="",...rest]=line.split("|"); return {question:question.trim(), finding:finding.trim(), source:rest.join("|").trim()}; }) })} /></label>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button className="btn-primary" type="button" onClick={() => apply(false)} disabled={busy}>Add to Alverri</button>
                {analysis?.duplicate_import && <button className="btn-secondary" type="button" onClick={() => apply(true)} disabled={busy}>Import anyway</button>}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
