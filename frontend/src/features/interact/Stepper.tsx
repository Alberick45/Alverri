import { useEffect, useState } from "react";

/** Back, Next and Play for any walkthrough. */
export function useStepper(length: number) {
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    if (at >= length - 1) { setPlaying(false); return; }
    const timer = setTimeout(() => setAt(at + 1), 4000);
    return () => clearTimeout(timer);
  }, [playing, at, length]);
  const go = (to: number) => { setPlaying(false); setAt(Math.max(0, Math.min(length - 1, to))); };
  return { at, playing, go, reset: () => go(0), toggle: () => { if (!playing && at >= length - 1) setAt(0); setPlaying(!playing); } };
}

export function Controls({ stepper, length }: { stepper: ReturnType<typeof useStepper>; length: number }) {
  const { at, playing, go, toggle } = stepper;
  return (
    <div className="rate-row">
      <button type="button" className="btn-secondary" disabled={at === 0} onClick={() => go(at - 1)}>Back</button>
      <button type="button" className="btn-primary" disabled={at >= length - 1} onClick={() => go(at + 1)}>Next</button>
      <button type="button" className="btn-ghost" onClick={toggle}>{playing ? "Pause" : "Play"}</button>
      <span>Step {at + 1} of {length}</span>
    </div>
  );
}
