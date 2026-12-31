import { NavLink, useLocation, useNavigate, useOutlet } from "react-router-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MotionConfig, motion } from "motion/react";
import { BeeLogo } from "./BeeFlight";
import { CommandPalette, type Command } from "./CommandPalette";
import { FocusTimer } from "./FocusTimer";
import { SnowLayer } from "./SnowLayer";
import { navGroups, navItems } from "./nav";
import { isReducedMotion, useTheme } from "./prefs";
import { Helper } from "../features/helper/Helper";
import { chooseProfile } from "./profile";

type Health = "pending" | "ok" | "error";

export function Layout() {
  const [health, setHealth] = useState<Health>("pending");
  const [addOpen, setAddOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  const [theme, toggleTheme] = useTheme();
  const addRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const page = useOutlet();

  useEffect(() => {
    document.documentElement.classList.toggle("reduce-motion", isReducedMotion());
    let alive = true;
    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(() => { if (alive) setHealth("ok"); })
      .catch(() => { if (alive) setHealth("error"); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    function onDoc(e: MouseEvent) { if (addRef.current && !addRef.current.contains(e.target as Node)) setAddOpen(false); }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setAddOpen(false);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((v) => !v); }
    }
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); window.removeEventListener("keydown", onKey); };
  }, []);

  const triggerAdd = useCallback((kind: "topic" | "link" | "file" | "note") => {
    setAddOpen(false);
    const send = (name: string, delay: number) => setTimeout(() => window.dispatchEvent(new CustomEvent(name, { detail: { kind } })), delay);
    // wait for the next screen to appear before asking it to open something
    if (kind === "note") { navigate("/brain"); send("alverri:add", 350); return; }
    if (kind === "file") { navigate("/library"); send("alverri:open-file-picker", 400); return; }
    const onTree = window.location.pathname === "/tree";
    if (!onTree) navigate("/tree");
    send("alverri:add", onTree ? 0 : 400);
  }, [navigate]);

  const commands = useMemo<Command[]>(() => [
    ...[...navItems, { to: "/help", label: "Help" }].map((n) => ({ label: n.label, hint: "Go to", run: () => navigate(n.to) })),
    ...(["topic", "link", "file", "note"] as const).map((k) => ({ label: `Add a ${k}`, hint: "Action", run: () => triggerAdd(k) })),
    { label: theme === "dark" ? "Switch to light theme" : "Switch to night theme", hint: "Appearance", run: toggleTheme },
  ], [theme, toggleTheme, navigate, triggerAdd]);

  return (
    <MotionConfig reducedMotion={isReducedMotion() ? "always" : "user"}>
      <div className="app-shell">
        <div className="ambient" aria-hidden="true">
          <span className="ambient-grid" />
          <span className="ambient-orb a" />
          <span className="ambient-orb b" />
          <span className="ambient-orb c" />
          <SnowLayer />
        </div>

        <aside className="sidebar">
          <div className="brand">
            <BeeLogo />
            <div>
              <div className="brand-name">Alverri</div>
              <div className="brand-tag">Your learning companion</div>
            </div>
          </div>

          <nav className="nav" aria-label="Main">
            {navGroups.map((group) => (
              <div className="nav-group" key={group.label}>
                <div className="nav-label">{group.label}</div>
                {group.items.map(({ to, label, icon: Icon }) => (
                  <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => "nav-link" + (isActive ? " active" : "")}>
                    {({ isActive }) => (
                      <>
                        {isActive && <motion.span layoutId="nav-glow" className="nav-glow" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                        <Icon className="nav-icon" />
                        <span>{label}</span>
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>

          <div className="sidebar-foot">
            <p><span className="prompt-mark">~$</span> small, steady steps</p>
            <p className="built-by">Built by MIMa</p>
          </div>
        </aside>

        <main className="main">
          <div className="topbar">
            <button type="button" className="palette-open" onClick={() => setPalette(true)}>
              <span>Search or jump to…</span><kbd>Ctrl K</kbd>
            </button>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              {health === "error" && (
                <div className="pill" role="status">
                  <span className="status-dot err" />
                  <span>Backend offline. Start Alverri with start.bat.</span>
                </div>
              )}
              <button type="button" className="theme-toggle" onClick={() => chooseProfile("")} aria-label="Switch profile" title="Switch profile">👤</button>
              <button type="button" className="theme-toggle" onClick={toggleTheme} aria-label={theme === "dark" ? "Switch to light theme" : "Switch to night theme"}>
                <motion.span key={theme} initial={{ rotate: -90, scale: 0.4 }} animate={{ rotate: 0, scale: 1 }}>{theme === "dark" ? "☀" : "☾"}</motion.span>
              </button>
              {location.pathname !== "/help" && <div className="add-menu-wrap" ref={addRef}>
                <button className="btn-primary add-menu-btn" type="button" aria-haspopup="menu" aria-expanded={addOpen} onClick={() => setAddOpen((v) => !v)}>+ Add</button>
                {addOpen && (
                  <div className="add-menu" role="menu" aria-label="Add">
                    <button role="menuitem" type="button" className="add-menu-item" onClick={() => triggerAdd("topic")}>Topic</button>
                    <button role="menuitem" type="button" className="add-menu-item" onClick={() => triggerAdd("link")}>Link</button>
                    <button role="menuitem" type="button" className="add-menu-item" onClick={() => triggerAdd("file")}>File</button>
                    <button role="menuitem" type="button" className="add-menu-item" onClick={() => triggerAdd("note")}>Note</button>
                  </div>
                )}
              </div>}
            </div>
          </div>
          {/* only the new page animates in, so nothing waits for the old one to leave */}
          <motion.div key={location.pathname} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease: [0.2, 0, 0, 1] }}>
            {page}
          </motion.div>
        </main>

        <FocusTimer />
        <CommandPalette open={palette} onClose={() => setPalette(false)} commands={commands} />
        <Helper onAddTopic={() => triggerAdd("topic")} />
      </div>
    </MotionConfig>
  );
}
