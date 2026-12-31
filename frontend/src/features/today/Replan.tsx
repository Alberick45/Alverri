import { useState } from "react";
import { post } from "../../components/api";

/** For when the day changes under you: say how much time is really left. */
export function Replan({ onDone, onError }: { onDone: () => void; onError: (text: string) => void }) {
  const [minutes, setMinutes] = useState(30);
  const [busy, setBusy] = useState(false);
  async function go(value: number) {
    setBusy(true);
    try { await post("/api/planner/replan", { minutes: value }); onDone(); }
    catch (e) { onError((e as Error).message); }
    setBusy(false);
  }
  return (
    <section className="panel">
      <div className="panel-header"><div><h3 className="panel-title">Your time changed?</h3><p className="panel-sub">A surprise class or errand. Deadlines are kept first, and nothing is lost.</p></div></div>
      <div className="rate-row">
        <input className="input days" type="number" min={0} max={900} aria-label="Minutes you still have today" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
        <span>min left</span>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => go(minutes)}>Replan</button>
        <button type="button" className="btn-ghost" disabled={busy} onClick={() => go(0)}>I'm done for today</button>
      </div>
    </section>
  );
}
