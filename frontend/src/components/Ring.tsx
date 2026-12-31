import type { ReactNode } from "react";
import { motion } from "motion/react";

/** A progress ring; value runs from 0 to 1. */
export function Ring({ value, size, stroke, children }: { value: number; size: number; stroke: number; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const v = Math.min(1, Math.max(0, value || 0));
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <defs>
          <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#5eead4" /><stop offset="0.5" stopColor="#a78bfa" /><stop offset="1" stopColor="#fbbf77" />
          </linearGradient>
        </defs>
        <circle className="ring-track" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="url(#ring-grad)" strokeWidth={stroke} strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          initial={{ pathLength: 0 }} animate={{ pathLength: v, opacity: v ? 1 : 0 }} transition={{ duration: 0.9, ease: [0.2, 0, 0, 1] }} />
      </svg>
      <div className="ring-label">{children}</div>
    </div>
  );
}
