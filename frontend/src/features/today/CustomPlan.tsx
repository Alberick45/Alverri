import { useState, type FormEvent } from "react";
import { post } from "../../components/api";

export function CustomPlan({ onAdded }: { onAdded: () => void }) {
  const [reason, setReason] = useState("");
  const [minutes, setMinutes] = useState(20);
  const [type, setType] = useState("do");
  const [err, setErr] = useState("");

  async function add(e: FormEvent) {
    e.preventDefault(); setErr("");
    try {
      await post("/api/planner/activities/custom", { minutes, reason, type });
      setReason("");
      onAdded();
    } catch (x) { setErr((x as Error).message); }
  }

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h3 className="panel-title">Something came up?</h3>
          <p className="panel-sub">Add your own plan for today.</p>
        </div>
      </div>
      <form className="form" onSubmit={add}>
        <label className="field"><span>What will you do?</span>
          <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Revise chapter 2 before class" />
        </label>
        <div className="field-row">
          <label className="field"><span>Minutes</span>
            <input className="input" type="number" min={5} max={240} value={minutes} onChange={(e) => setMinutes(Number(e.target.value || 0))} />
          </label>
          <label className="field"><span>Type</span>
            <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="do">Do</option>
              <option value="learn">Learn</option>
              <option value="recall">Recall</option>
              <option value="practice">Practice</option>
              <option value="research">Research</option>
            </select>
          </label>
        </div>
        <button className="btn-primary" type="submit" disabled={!reason.trim()}>Add to today</button>
        {err && <p className="banner banner-error" role="alert">{err}</p>}
      </form>
    </section>
  );
}
