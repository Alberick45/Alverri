import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { post } from "./api";
import { burst } from "./confetti";
import { Ring } from "./Ring";

type Focus = { id: number; title: string; total: number; endsAt: number | null; left: number };
const KEY = "alverri.focus";
export type FocusRequest = { id: number; title: string; minutes: number };

export const startFocus = (detail: FocusRequest) => window.dispatchEvent(new CustomEvent("alverri:focus", { detail }));

function chime() {
  try {
    const audio = new AudioContext();
    [523, 659, 784].forEach((freq, i) => {
      const tone = audio.createOscillator(), gain = audio.createGain(), at = audio.currentTime + i * 0.18;
      tone.frequency.value = freq;
      gain.gain.setValueAtTime(0.12, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
      tone.connect(gain).connect(audio.destination);
      tone.start(at); tone.stop(at + 0.5);
    });
  } catch { /* no sound device */ }
}

function load(): Focus | null {
  try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; }
}

/** A countdown that stays with you on every screen and survives a page reload. */
export function FocusTimer() {
  const [focus, setFocus] = useState<Focus | null>(load);
  const [now, setNow] = useState(Date.now());
  const [err, setErr] = useState("");

  useEffect(() => {
    const onStart = (e: Event) => {
      const d = (e as CustomEvent<FocusRequest>).detail;
      const total = Math.max(1, d.minutes) * 60;
      setErr("");
      setFocus({ id: d.id, title: d.title, total, endsAt: Date.now() + total * 1000, left: total });
      setNow(Date.now());
    };
    window.addEventListener("alverri:focus", onStart);
    return () => window.removeEventListener("alverri:focus", onStart);
  }, []);

  useEffect(() => { focus ? localStorage.setItem(KEY, JSON.stringify(focus)) : localStorage.removeItem(KEY); }, [focus]);

  const running = !!focus?.endsAt;
  const left = !focus ? 0 : focus.endsAt ? Math.max(0, Math.round((focus.endsAt - now) / 1000)) : focus.left;

  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [running]);

  useEffect(() => {
    if (running && left === 0) { setFocus((f) => f && { ...f, endsAt: null, left: 0 }); chime(); }
  }, [running, left]);

  async function done() {
    if (!focus) return;
    try {
      const spent = Math.round((focus.total - left) / 60);
      await post(`/api/planner/activities/${focus.id}/done${spent >= 1 ? `?minutes=${spent}` : ""}`);
      burst(window.innerWidth - 180, window.innerHeight - 160);
      window.dispatchEvent(new CustomEvent("alverri:plan-changed"));
      setFocus(null);
    } catch (e) { setErr((e as Error).message); }
  }

  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;

  return (
    <AnimatePresence>
      {focus && (
        <motion.aside className={`focus-dock${left === 0 ? " finished" : ""}`} aria-label="Focus timer"
          initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}>
          <Ring value={1 - left / focus.total} size={64} stroke={6}><strong>{clock}</strong></Ring>
          <div className="focus-info">
            <span className="focus-title">{focus.title}</span>
            <span className="focus-sub">{left === 0 ? "Time is up. Nice work." : running ? "Focusing" : "Paused"}{err && ` · ${err}`}</span>
            <div className="focus-actions">
              {left > 0 && <button type="button" className="btn-secondary" onClick={() => setFocus({ ...focus, endsAt: running ? null : Date.now() + left * 1000, left })}>{running ? "Pause" : "Resume"}</button>}
              <button type="button" className="btn-primary" onClick={done}>Done</button>
              <button type="button" className="btn-ghost" onClick={() => setFocus(null)}>Stop</button>
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
