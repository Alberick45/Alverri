import { NavLink, Outlet } from "react-router-dom";
import { useEffect, useState } from "react";
import { BrainIcon, StudyIcon, TodayIcon, TreeIcon } from "./Icons";
import { SnowLayer } from "./SnowLayer";

type Health = "pending" | "ok" | "error";

const navItems = [
  { to: "/", label: "Today", icon: TodayIcon, end: true },
  { to: "/tree", label: "Knowledge tree", icon: TreeIcon, end: false },
  { to: "/study", label: "Study room", icon: StudyIcon, end: false },
  { to: "/brain", label: "My brain", icon: BrainIcon, end: false },
];

export function Layout() {
  const [health, setHealth] = useState<Health>("pending");

  useEffect(() => {
    let alive = true;
    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(() => { if (alive) setHealth("ok"); })
      .catch(() => { if (alive) setHealth("error"); });
    return () => { alive = false; };
  }, []);

  const statusLabel =
    health === "ok" ? "Backend connected" : health === "error" ? "Backend offline" : "Connecting...";

  return (
    <div className="app-shell">
      <div className="ambient" aria-hidden="true">
        <span className="ambient-orb a" />
        <span className="ambient-orb b" />
        <span className="ambient-orb c" />
        <SnowLayer />
      </div>

      <aside className="sidebar">
        <div className="brand">
          <img className="brand-mark" src="/alverriicon.jpg" alt="Alverri logo" />
          <div>
            <div className="brand-name">Alverri</div>
            <div className="brand-tag">Your learning companion</div>
          </div>
        </div>

        <nav className="nav" aria-label="Main">
          <div className="nav-label">Workspace</div>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => "nav-link" + (isActive ? " active" : "")}
              >
                <Icon className="nav-icon" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-foot">
          <div className="quote-mark" aria-hidden="true">"</div>
          <p>Small, steady steps build a mind you can trust.</p>
        </div>
      </aside>

      <main className="main">
        <div className="topbar reveal">
          <div className="topbar-left">
            <span className="topbar-greeting">A calm place to learn</span>
          </div>
          <div className="pill" role="status" aria-live="polite" title="Frontend to backend health check">
            <span className={"status-dot " + (health === "ok" ? "ok" : health === "error" ? "err" : "pending")} />
            <span>{statusLabel}</span>
          </div>
        </div>
        <Outlet />
      </main>
    </div>
  );
}
