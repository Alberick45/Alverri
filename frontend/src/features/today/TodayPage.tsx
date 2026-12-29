import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { SceneBanner } from "../../components/SceneBanner";
import { StudyElsewhere } from "./StudyElsewhere";
import { PickTopic } from "./PickTopic";
import { WebSwitch } from "../web/WebSwitch";

type Activity = { id: number; type: string; topic_id: number | null; topic_title?: string | null; minutes: number; reason: string; status: string; date: string; picked?: number };
type Plan = { date: string; minutes_available: number; items: Activity[] };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { headers: { "Content-Type": "application/json", ...(init?.headers || {}) }, ...init });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as any).detail || `Request failed (${res.status})`);
  return body as T;
}

const typeLabel: Record<string, string> = { learn: "Learn", recall: "Recall", research: "Research", practice: "Practice", do: "Do" };

export function TodayPage() {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [minutes, setMinutes] = useState(40);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [customReason, setCustomReason] = useState("");
  const [customMinutes, setCustomMinutes] = useState(20);
  const [customType, setCustomType] = useState("do");

  async function load(min = minutes) {
    setErr(null);
    try { setPlan(await api<Plan>(`/api/planner/today?minutes_available=${min}`)); }
    catch (e: any) { setErr(e.message); }
  }
  useEffect(() => { load(); }, []);

  async function reshuffle() {
    setBusy(true); setErr(null);
    try { setPlan(await api<Plan>("/api/planner/reshuffle", { method: "POST", body: JSON.stringify({ minutes_available: minutes }) })); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  async function markDone(id: number) {
    setErr(null);
    try {
      const updated = await api<Activity>(`/api/planner/activities/${id}/done`, { method: "POST" });
      setPlan((p) => p ? { ...p, items: p.items.map(i => i.id === id ? { ...i, ...updated } : i) } : p);
    } catch (e: any) { setErr(e.message); }
  }

  async function addCustom(e: React.FormEvent) {
    e.preventDefault(); setErr(null);
    try {
      const item = await api<Activity>("/api/planner/activities/custom", { method: "POST", body: JSON.stringify({ minutes: customMinutes, reason: customReason, type: customType }) });
      setPlan((p) => p ? { ...p, items: [...p.items, item] } : p);
      setCustomReason("");
    } catch (e: any) { setErr(e.message); }
  }

  const items = plan?.items || [];
  const doneCount = items.filter(i => i.status === "done").length;
  const total = items.reduce((s, i) => s + (i.minutes || 0), 0);

  return (
    <div className="page">
      <header className="page-header reveal">
        <div>
          <h1 className="page-title">Today</h1>
          <p className="page-sub">
            A calm plan that adapts to you. Each activity has a reason, so you always know why it matters.
          </p>
        </div>
        <div className="header-meta">
          <div className="pill"><strong>{items.length}</strong> activities</div>
          <div className="pill"><strong>{total}</strong> min</div>
        </div>
      </header>

      {err && <div className="banner banner-error reveal" role="status">{err}</div>}

      <SceneBanner />

      <div className="today-layout">
        <div className="stack">
        <PickTopic onAdded={() => load()} />
        <section className="panel reveal d2">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Today's plan</h3>
              <p className="panel-sub">Your activities, each with a clear reason.</p>
            </div>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <label className="field" style={{ minWidth: 140, margin: 0 }}>
                <span>Minutes</span>
                <input className="input" type="number" min={10} max={180} value={minutes} onChange={(e) => setMinutes(Number(e.target.value || 0))} />
              </label>
              <button className="btn-secondary" type="button" onClick={reshuffle} disabled={busy}>{busy ? "Planning..." : "Reshuffle"}</button>
            </div>
          </div>

          <div className="activity-list">
            {items.length === 0 ? (
              <div className="activity">
                <div className="activity-time">--</div>
                <div style={{ flex: 1 }}>
                  <div className="activity-title">No plan yet</div>
                  <p className="activity-reason">Add some topics in Knowledge tree, then reshuffle to generate your plan.</p>
                </div>
              </div>
            ) : items.map((a) => (
              <div className="activity" key={a.id} style={a.status === "done" ? { opacity: 0.72 } : undefined}>
                <div className="activity-time">{a.minutes} min</div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4, flexWrap: "wrap" }}>
                    <div className="activity-title">{a.topic_title || "Your own plan"}</div>
                    <span className={`tag ${a.type === "recall" ? "recall" : a.type === "research" ? "research" : a.type === "practice" ? "practice" : "learn"}`}>{typeLabel[a.type] || a.type}</span>
                    {a.status === "done" && <span className="tag practice">Done</span>}
                  </div>
                  <p className="activity-reason">{a.reason}</p>
                </div>
                {a.topic_id && a.status !== "done" && <Link className="btn-primary" to={`/study?topicId=${a.topic_id}`}>Start</Link>}
                {!!a.picked && a.status !== "done" && <button className="btn-ghost" type="button" onClick={() => fetch(`/api/planner/activities/${a.id}`, { method: "DELETE" }).then(() => load())}>Remove</button>}
                <button className="btn-ghost" type="button" onClick={() => markDone(a.id)} disabled={a.status === "done"}>
                  {a.status === "done" ? "Done" : "Mark done"}
                </button>
              </div>
            ))}
          </div>
        </section>
        <StudyElsewhere version={plan} />
        <WebSwitch />
        </div>

        <div className="stack">
          <section className="panel reveal d3">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Something came up?</h3>
                <p className="panel-sub">Add your own plan for today.</p>
              </div>
            </div>
            <form className="form" onSubmit={addCustom}>
              <label className="field"><span>What will you do?</span>
                <input className="input" value={customReason} onChange={(e) => setCustomReason(e.target.value)} placeholder="e.g. Revise chapter 2 before class" />
              </label>
              <div className="field-row">
                <label className="field"><span>Minutes</span>
                  <input className="input" type="number" min={5} max={240} value={customMinutes} onChange={(e) => setCustomMinutes(Number(e.target.value || 0))} />
                </label>
                <label className="field"><span>Type</span>
                  <select className="input" value={customType} onChange={(e) => setCustomType(e.target.value)}>
                    <option value="do">Do</option>
                    <option value="learn">Learn</option>
                    <option value="recall">Recall</option>
                    <option value="practice">Practice</option>
                    <option value="research">Research</option>
                  </select>
                </label>
              </div>
              <button className="btn-primary" type="submit" disabled={!customReason.trim()}>Add to today</button>
            </form>
          </section>

          <section className="panel reveal d3">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Progress</h3>
                <p className="panel-sub">Small steps count.</p>
              </div>
            </div>
            <div className="row-list">
              <div className="row"><div><div className="row-title">Completed</div><div className="row-sub">Activities finished today</div></div><div className="row-meta">{doneCount}/{items.length}</div></div>
              <div className="row"><div><div className="row-title">Planned time</div><div className="row-sub">Fits your session</div></div><div className="row-meta">{total} min</div></div>
            </div>
          </section>

          <section className="panel reveal d4">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Why this plan</h3>
                <p className="panel-sub">Alverri explains every choice.</p>
              </div>
            </div>
            <div className="row-list">
              <div className="row"><div><div className="row-title">Weak spots first</div><div className="row-sub">Topics with lower mastery get gentle recall.</div></div></div>
              <div className="row"><div><div className="row-title">Spaced reviews</div><div className="row-sub">Due topics come back before you forget.</div></div></div>
              <div className="row"><div><div className="row-title">New topics</div><div className="row-sub">New areas get a clear introduction.</div></div></div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

