import { pasteKeeping } from "../notes/paste";
import { useEffect, useState } from "react";

type Topic = { id: number; title: string };
type Explanation = { id: number; topic_id: number; topic_title: string; text: string; created_at: string };
type Habit = { id: number; statement: string; signal_count: number; status: string };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { headers: { "Content-Type": "application/json", ...(init?.headers || {}) }, ...init });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as any).detail || `Request failed (${res.status})`);
  return body as T;
}

export function BrainPage() {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [explanations, setExplanations] = useState<Explanation[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [topicId, setTopicId] = useState<number | "">("");
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function refresh() {
    const [t, e, h] = await Promise.all([api<{ topics: Topic[] }>("/api/tree"), api<Explanation[]>("/api/brain/explanations"), api<Habit[]>("/api/brain/habits")]);
    setTopics(t.topics || []); setExplanations(e); setHabits(h.filter((x) => x.signal_count > 0));
  }
  useEffect(() => { refresh().catch((e) => setErr(e.message)); }, []);
  useEffect(() => {
    function onAdd(e: Event) {
      const detail = (e as CustomEvent).detail as { kind?: string } | undefined;
      if (detail?.kind === "note") { setTimeout(() => document.getElementById("brain-note-input")?.focus(), 50); }
    }
    window.addEventListener("alverri:add", onAdd as EventListener);
    return () => window.removeEventListener("alverri:add", onAdd as EventListener);
  }, []);

  async function saveExplanation(e: React.FormEvent) {
    e.preventDefault(); setErr(null); setMsg(null);
    if (!topicId || !text.trim()) return;
    try {
      await api("/api/brain/explanations", { method: "POST", body: JSON.stringify({ topic_id: Number(topicId), text }) });
      setText(""); setMsg("Explanation saved."); await refresh();
    } catch (e: any) { setErr(e.message); }
  }
  async function setHabitStatus(id: number, status: string) {
    setErr(null); setMsg(null);
    try { await api(`/api/brain/habits/${id}/status`, { method: "POST", body: JSON.stringify({ status }) }); await refresh(); }
    catch (e: any) { setErr(e.message); }
  }
  async function exportData() {
    setErr(null);
    try {
      const data = await api<any>("/api/brain/export");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = "alverri-export.json"; a.click();
      URL.revokeObjectURL(url);
      setMsg("Export downloaded.");
    } catch (e: any) { setErr(e.message); }
  }

  return (
    <div className="page">
      <header className="page-header reveal">
        <div>
          <div className="page-kicker"><span className="kicker-dot" />Your thinking, made visible</div>
          <h1 className="page-title">My brain</h1>
          <p className="page-sub">A place for your own explanations and the learning habits Alverri notices. You stay in control.</p>
        </div>
        <div className="header-meta"><button className="btn-secondary" type="button" onClick={exportData}>Export my data</button></div>
      </header>

      {(err || msg) && <div className={`banner reveal ${err ? "banner-error" : "banner-ok"}`} role="status">{err || msg}</div>}

      <div className="today-layout">
        <section className="panel reveal d1">
          <div className="panel-header">
            <div><h3 className="panel-title">My explanations</h3><p className="panel-sub">Write what you understand, in your own words.</p></div>
            <span className="tag practice">Reflect</span>
          </div>

          <form className="form" onSubmit={saveExplanation} style={{ marginBottom: 18 }}>
            <label className="field"><span>Topic</span>
              <select className="input" value={topicId} onChange={(e) => setTopicId(e.target.value ? Number(e.target.value) : "")}>
                <option value="">Choose a topic...</option>
                {topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
              </select>
            </label>
            <label className="field"><span>Your explanation</span>
              <textarea className="input" style={{ minHeight: 120, resize: "vertical" }} value={text} onPaste={(e) => pasteKeeping(e, text, setText)} onChange={(e) => setText(e.target.value)} placeholder="Explain it in your own words..." />
            </label>
            <button className="btn-primary" type="submit" disabled={!topicId || !text.trim()}>Save explanation</button>
          </form>

          <div className="activity-list">
            {explanations.length === 0 ? (
              <div className="activity">
                <div className="activity-time" style={{ background: "#FFF7ED", color: "#B45309" }}>Note</div>
                <div style={{ flex: 1 }}>
                  <div className="activity-title">No explanations yet</div>
                  <p className="activity-reason">After a lesson, write what you learned here. Your words, your understanding.</p>
                </div>
              </div>
            ) : explanations.map((ex) => (
              <div className="activity" key={ex.id}>
                <div className="activity-time" style={{ background: "#EEF2FF", color: "#4338CA" }}>Note</div>
                <div style={{ flex: 1 }}>
                  <div className="activity-title">{ex.topic_title}</div>
                  <p className="activity-reason">{ex.text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="stack">
          <section className="panel reveal d2">
            <div className="panel-header">
              <div><h3 className="panel-title">Habits Alverri noticed</h3><p className="panel-sub">Patterns only change the app when you confirm them.</p></div>
            </div>
            <div className="row-list">
              {habits.length === 0 ? (
                <div className="row"><div><div className="row-title">Nothing noticed yet</div><div className="row-sub">As you study, Alverri may notice patterns. You'll always confirm before they change anything.</div></div></div>
              ) : habits.map((h) => (
                <div className="row" key={h.id} style={{ alignItems: "flex-start" }}>
                  <div style={{ flex: 1 }}>
                    <div className="row-title">{h.statement}</div>
                    <div className="row-sub">Signals: {h.signal_count} · Status: {h.status}</div>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {h.status !== "confirmed" && <button className="btn-ghost" type="button" onClick={() => setHabitStatus(h.id, "confirmed")}>Confirm</button>}
                    {h.status !== "rejected" && <button className="btn-ghost" type="button" onClick={() => setHabitStatus(h.id, "rejected")}>Reject</button>}
                  </div>
                </div>
              ))}
            </div>
            <p className="empty-note"><strong>You decide:</strong> a habit only applies after you confirm it.</p>
          </section>

          <section className="panel reveal d3">
            <div className="panel-header"><div><h3 className="panel-title">Your voice matters</h3><p className="panel-sub">Alverri is transparent about what it learns.</p></div></div>
            <div className="row-list">
              <div className="row"><div><div className="row-title">See the reason</div><div className="row-sub">Every suggestion shows why it was made.</div></div></div>
              <div className="row"><div><div className="row-title">Edit or reject</div><div className="row-sub">You can correct Alverri anytime.</div></div></div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
