import { useEffect, useState } from "react";
import { api } from "../../components/api";

type Status = { enabled: boolean; lessons: number; waiting: number; next: string[]; sites: string[]; now: string; offline: boolean };

export function WebSwitch() {
  const [status, setStatus] = useState<Status | null>(null);
  const load = () => api<Status>("/api/web/status").then(setStatus).catch(() => setStatus(null));
  useEffect(() => {
    void load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, []);
  if (!status) return null;
  const toggle = () => api<Status>("/api/web/enabled", { method: "PUT", body: JSON.stringify({ enabled: !status.enabled }) }).then(setStatus);

  return (
    <section className="panel reveal d3">
      <h3 className="panel-title">Lessons in the background</h3>
      <p className="panel-sub">While Alverri is open it looks up your topics, today's first, and keeps the lessons for offline use. Only topic and course names are sent, to: {status.sites.join(", ")}.</p>
      <div className="rate-row">
        <button type="button" className={status.enabled ? "btn-secondary" : "btn-primary"} onClick={toggle}>{status.enabled ? "Switch off" : "Switch on"}</button>
        <span role="status">
          {!status.enabled ? "Off" : status.offline ? "No internet, will try again" : status.now ? `Looking up ${status.now}` : "On"}. {status.lessons} saved, {status.waiting} topics to do.
        </span>
      </div>
      {status.next.length > 0 && <p><small>Next: {status.next.join("; ")}</small></p>}
    </section>
  );
}
