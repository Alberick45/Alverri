import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { BrainIcon, ImportIcon, LibraryIcon, StudyIcon, TodayIcon, TreeIcon } from "./Icons";
import { SnowLayer } from "./SnowLayer";

type Health = "pending" | "ok" | "error";

const navItems = [
  { to: "/", label: "Today", icon: TodayIcon, end: true },
  { to: "/tree", label: "Knowledge tree", icon: TreeIcon, end: false },
  { to: "/library", label: "Library", icon: LibraryIcon, end: false },
  { to: "/import", label: "Import conversations", icon: ImportIcon, end: false },
  { to: "/study", label: "Study room", icon: StudyIcon, end: false },
  { to: "/brain", label: "My brain", icon: BrainIcon, end: false },
];

export function Layout() {
  const [health, setHealth] = useState<Health>("pending");
  const [addOpen, setAddOpen] = useState(false);
  const addRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    let alive = true;
    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(() => { if (alive) setHealth("ok"); })
      .catch(() => { if (alive) setHealth("error"); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    function onDoc(e: MouseEvent) { if (addRef.current && !addRef.current.contains(e.target as Node)) setAddOpen(false); }
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") setAddOpen(false); }
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); window.removeEventListener("keydown", onKey); };
  }, []);

  function triggerAdd(kind: "topic" | "link" | "file" | "note") {
    setAddOpen(false);
    if (kind === "note") {
      navigate("/brain");
      setTimeout(() => window.dispatchEvent(new CustomEvent("alverri:add", { detail: { kind } })), 120);
      return;
    }
    if (kind === "file") {
      navigate("/library");
      setTimeout(() => window.dispatchEvent(new CustomEvent("alverri:open-file-picker")), 160);
      return;
    }
    if (location.pathname !== "/tree") navigate("/tree");
    setTimeout(() => window.dispatchEvent(new CustomEvent("alverri:add", { detail: { kind } })), location.pathname !== "/tree" ? 180 : 0);
  }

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
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <div className="add-menu-wrap" ref={addRef}>
              <button className="btn-primary add-menu-btn" type="button" aria-haspopup="menu" aria-expanded={addOpen} onClick={() => setAddOpen((v) => !v)}>+ Add</button>
              {addOpen && (
                <div className="add-menu" role="menu" aria-label="Add">
                  <button role="menuitem" type="button" className="add-menu-item" onClick={() => triggerAdd("topic")}>Topic</button>
                  <button role="menuitem" type="button" className="add-menu-item" onClick={() => triggerAdd("link")}>Link</button>
                  <button role="menuitem" type="button" className="add-menu-item" onClick={() => triggerAdd("file")}>File</button>
                  <button role="menuitem" type="button" className="add-menu-item" onClick={() => triggerAdd("note")}>Note</button>
                </div>
              )}
            </div>
            <div className="pill" role="status" aria-live="polite" title="Frontend to backend health check">
              <span className={"status-dot " + (health === "ok" ? "ok" : health === "error" ? "err" : "pending")} />
              <span>{statusLabel}</span>
            </div>
          </div>
        </div>
        <Outlet />
      </main>
    </div>
  );
}
