import type { CSSProperties } from "react";

const flakes = Array.from({ length: 28 }).map((_, i) => {
  const left = (i * 37) % 100;
  const size = 4 + (i % 6) * 2;
  const dur = 10 + (i % 9) * 2;
  const delay = -1 * (i % 12);
  const drift = (i % 2 === 0 ? 1 : -1) * (18 + (i % 5) * 10);
  const opacity = 0.35 + ((i % 5) * 0.1);
  return { left, size, dur, delay, drift, opacity, key: i };
});

export function SnowLayer() {
  return (
    <div className="snow-layer" aria-hidden="true">
      {flakes.map((f) => (
        <span
          key={f.key}
          className="snowflake"
          style={{
            "--left": `${f.left}%`,
            "--size": `${f.size}px`,
            "--dur": `${f.dur}s`,
            "--delay": `${f.delay}s`,
            "--drift": `${f.drift}px`,
            "--opacity": f.opacity,
          } as CSSProperties}
        />
      ))}
    </div>
  );
}
