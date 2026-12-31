import { useEffect, useState } from "react";
import { api, post } from "../../components/api";
import { startFocus } from "../../components/FocusTimer";

type Now = { state: "due" | "short" | "passed" | null; item?: { id: number; title: string; minutes: number }; left?: number; planned?: number; count?: number };
const LATER = 30 * 60 * 1000;

/** Time to start, time running out, or time gone: each with an answer you can give. */
export function Alert({ version, onChanged }: { version: unknown; onChanged: () => void }) {
  const [now, setNow] = useState<Now>({ state: null });
  const [hidden, setHidden] = useState(() => Number(sessionStorage.getItem("alverri.later") || 0));
  useEffect(() => {
    const load = () => api<Now>("/api/life/now").then(setNow).catch(() => undefined);
    load();
    const timer = window.setInterval(load, 60000);
    return () => window.clearInterval(timer);
  }, [version]);
  if (!now.state || !now.item || Date.now() < hidden) return null;
  const later = () => { const until = Date.now() + LATER; sessionStorage.setItem("alverri.later", String(until)); setHidden(until); };
  async function notToday() {
    const reason = window.prompt("What came up? (optional)");
    if (reason === null) return;
    await post("/api/life/not-today", { text: reason });
    onChanged();
  }
  const replan = () => post("/api/planner/replan", { minutes: now.left }).then(onChanged);
  const item = now.item;

  return (
    <div className="banner banner-ok organise-note" role="status">
      <span>
        {now.state === "due" && `Time for ${item.title} (${item.minutes} min).`}
        {now.state === "short" && `You have ${now.left} minutes of free time left, but ${now.planned} planned.`}
        {now.state === "passed" && `Today's free time has passed with ${now.count} not done. They stay on your list of what is behind.`}
      </span>
      <span className="rate-row">
        {now.state === "due" && <button type="button" className="btn-primary" onClick={() => { startFocus(item); later(); }}>Start</button>}
        {now.state === "short" && <button type="button" className="btn-primary" onClick={replan}>Fit what I can</button>}
        <button type="button" className="btn-ghost" onClick={later}>Later</button>
        {now.state !== "passed" && <button type="button" className="btn-ghost" onClick={notToday}>Not today</button>}
      </span>
    </div>
  );
}
