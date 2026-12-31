import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { isReducedMotion } from "./prefs";

const FIRST_MS = 6000;
const EVERY_MS = 75000;

/** The little creature from the logo takes off now and then, loops around and comes home. Click the logo to send it. */
export function BeeLogo() {
  const [flight, setFlight] = useState<{ x: number; y: number; n: number } | null>(null);

  function launch() {
    if (isReducedMotion() || document.hidden) return;
    const box = document.querySelector(".brand-mark")?.getBoundingClientRect();
    if (box) setFlight((f) => f ?? { x: box.left, y: box.top, n: Date.now() });
  }

  useEffect(() => {
    const first = window.setTimeout(launch, FIRST_MS);
    const timer = window.setInterval(launch, EVERY_MS);
    return () => { window.clearTimeout(first); window.clearInterval(timer); };
  }, []);

  const w = window.innerWidth, h = window.innerHeight;
  // offsets from the logo: out across the page, a loop, and back
  const x = [0, w * 0.18, w * 0.42, w * 0.7, w * 0.62, w * 0.55, w * 0.66, w * 0.34, w * 0.1, 0];
  const y = [0, h * 0.16, h * 0.04, h * 0.2, h * 0.36, h * 0.2, h * 0.1, h * 0.4, h * 0.14, 0];

  return (
    <>
      <button type="button" className="brand-button" onClick={launch} aria-label="Let the Alverri creature fly">
        <img className={`brand-mark${flight ? " away" : ""}`} src="/alverriicon.jpg" alt="Alverri logo" />
      </button>
      {flight && createPortal(
        <motion.div key={flight.n} className="bee" aria-hidden="true" style={{ left: flight.x, top: flight.y }}
          initial={{ x: 0, y: 0, scale: 0.4, opacity: 0 }}
          animate={{ x, y, scale: [0.4, 1.1, 1, 1.15, 0.95, 1, 1.1, 1, 0.8, 0.4], opacity: [0, 1, 1, 1, 1, 1, 1, 1, 1, 0] }}
          transition={{ duration: 11, ease: "easeInOut" }}
          onAnimationComplete={() => setFlight(null)}>
          <span className="bee-wing left" /><span className="bee-wing right" />
          <img src="/helper.png" alt="" />
          <span className="bee-trail" />
        </motion.div>, document.body)}
    </>
  );
}
