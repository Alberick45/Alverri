import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { SceneBanner } from "../../components/SceneBanner";
import { Ring } from "../../components/Ring";
import { burst } from "../../components/confetti";
import { api, post } from "../../components/api";
import { Needs } from "./Needs";
import { Alert } from "./Alert";
import { PickTopic } from "./PickTopic";
import { Replan } from "./Replan";
import { PlanList, type Activity } from "./PlanList";
import { CustomPlan } from "./CustomPlan";
import { Heatmap } from "./Heatmap";
import { WebSwitch } from "../web/WebSwitch";

type Plan = { date: string; minutes_available: number; items: Activity[]; timetable?: boolean; accepted?: boolean; accept_at?: string };

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export function TodayPage() {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [minutes, setMinutes] = useState(40);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    setErr(null);
    try { setPlan(await api<Plan>(`/api/planner/today?minutes_available=${minutes}`)); }
    catch (e) { setErr((e as Error).message); }
  }
  useEffect(() => {
    load();
    window.addEventListener("alverri:plan-changed", load);
    return () => window.removeEventListener("alverri:plan-changed", load);
  }, []);

  async function reshuffle() {
    setBusy(true); setErr(null);
    try { setPlan(await post<Plan>("/api/planner/reshuffle", { minutes_available: minutes })); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  async function accept() {
    try { await post("/api/planner/accept"); await load(); }
    catch (e) { setErr((e as Error).message); }
  }
  async function markDone(id: number, at: DOMRect) {
    setErr(null);
    try {
      const updated = await post<Activity>(`/api/planner/activities/${id}/done`);
      burst(at.left + at.width / 2, at.top + at.height / 2);
      setPlan((p) => p ? { ...p, items: p.items.map((i) => (i.id === id ? { ...i, ...updated } : i)) } : p);
    } catch (e) { setErr((e as Error).message); }
  }
  async function remove(id: number) {
    try { await api(`/api/planner/activities/${id}`, { method: "DELETE" }); await load(); }
    catch (e) { setErr((e as Error).message); }
  }

  const items = plan?.items || [];
  const doneItems = items.filter((i) => i.status === "done");
  const total = items.reduce((s, i) => s + (i.minutes || 0), 0);
  const doneMinutes = doneItems.reduce((s, i) => s + (i.minutes || 0), 0);
  const allDone = items.length > 0 && doneItems.length === items.length;
  const next = items.find((i) => i.status !== "done");

  return (
    <div className="page">
      <SceneBanner
        title={`${greeting()}.`}
        line={!items.length ? "Nothing planned yet." : allDone ? "All done for today. Rest is part of learning." : `Next up: ${next?.topic_title || next?.reason}`}
        aside={
          <Ring value={total ? doneMinutes / total : 0} size={132} stroke={11}>
            <strong>{doneItems.length}/{items.length}</strong>
            <span>{doneMinutes} of {total} min</span>
          </Ring>
        }
      />

      {err && <div className="banner banner-error" role="status">{err}</div>}
      <Alert version={plan} onChanged={load} />

      <div className="bento">
        <div className="stack">
          <section className="panel">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Today's plan</h3>
                <p className="panel-sub">
                  {!plan?.timetable ? <>Weak spots first, then reviews that are due, then new topics. <Link to="/timetable">Set your timetable</Link></>
                    : !plan.minutes_available ? <>No free time set for today. <Link to="/timetable">Timetable</Link></>
                    : plan.accepted ? "Accepted. This is what you learn today."
                    : `Suggested. Change it or accept it; it is accepted for you at ${plan.accept_at}.`}
                </p>
              </div>
              {plan?.timetable ? (
                <div className="plan-tools">
                  {!plan.accepted && items.length > 0 && <>
                    <button className="btn-primary" type="button" onClick={accept}>Accept</button>
                    <button className="btn-secondary" type="button" onClick={reshuffle} disabled={busy}>{busy ? "Planning..." : "Suggest again"}</button>
                  </>}
                </div>
              ) : <div className="plan-tools">
                <input className="input" type="number" min={10} max={180} aria-label="Minutes you have today" value={minutes} onChange={(e) => setMinutes(Number(e.target.value || 0))} />
                <span>min</span>
                <button className="btn-secondary" type="button" onClick={reshuffle} disabled={busy}>{busy ? "Planning..." : "Reshuffle"}</button>
              </div>}
            </div>
            <PlanList items={items} open={!!plan?.timetable && !plan.accepted} onDone={markDone} onRemove={remove} />
          </section>
          <PickTopic onAdded={load} />
        </div>
        <div className="stack">
          <Needs version={plan} />
          {plan?.timetable && <Replan onDone={load} onError={setErr} />}
          <CustomPlan onAdded={load} />
          <WebSwitch />
        </div>
        <Heatmap version={plan} />
      </div>
    </div>
  );
}
