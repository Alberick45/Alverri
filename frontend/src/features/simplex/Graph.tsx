import type { Model } from "./solve";

const W = 420, H = 320, PAD = 36;

/** How far the region really goes along the axes, with a little room to spare. */
function extent(model: Model, extra: number[]): number {
  const edge = [0, 1].map((k) => Math.min(...model.rows.map((r) => (r.a[k] > 0 ? r.b / r.a[k] : Infinity))));
  return (Math.max(0, ...edge.filter(Number.isFinite), ...extra) || 10) * 1.15;
}

/** The corner points of the feasible region, in order round its edge. */
export function corners(model: Model, size = extent(model, [])): number[][] {
  const all = [...model.rows.map((r) => [r.a[0], r.a[1], r.b]), [-1, 0, 0], [0, -1, 0], [1, 0, size], [0, 1, size]];
  const found: number[][] = [];
  all.forEach(([a, b, c], i) => all.slice(i + 1).forEach(([d, e, f]) => {
    const det = a * e - b * d;
    if (Math.abs(det) < 1e-9) return;
    const p = [(c * e - b * f) / det + 0, (a * f - c * d) / det + 0];
    if (all.every(([u, v, w]) => u * p[0] + v * p[1] <= w + 1e-7) && !found.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-7)) found.push(p);
  }));
  const mid = [0, 1].map((k) => found.reduce((s, p) => s + p[k], 0) / (found.length || 1));
  return found.sort((p, q) => Math.atan2(p[1] - mid[1], p[0] - mid[0]) - Math.atan2(q[1] - mid[1], q[0] - mid[0]));
}

type Props = {
  model: Model;
  path?: number[][];   // corners visited; the last one is where you are
  drawn?: number;      // how many limit lines to draw on their own
  region?: boolean;    // shade the feasible region
  level?: number;      // draw the objective line Z = level
};

export function Graph({ model, path = [], drawn = 0, region = true, level }: Props) {
  const size = extent(model, path.flat());
  const points = corners(model, size);
  const x = (v: number) => PAD + (v / size) * (W - PAD - 12);
  const y = (v: number) => H - PAD - (v / size) * (H - PAD - 12);
  const here = path[path.length - 1];
  // the part of a x1 + b x2 = c that lies inside the picture
  const segment = (a: number, b: number, c: number) => {
    const ends = [[0, c / b], [size, (c - a * size) / b], [c / a, 0], [(c - b * size) / a, size]]
      .filter((p) => p.every((v) => Number.isFinite(v) && v >= -1e-9 && v <= size + 1e-9));
    return ends.length > 1 ? { x1: x(ends[0][0]), y1: y(ends[0][1]), x2: x(ends[ends.length - 1][0]), y2: y(ends[ends.length - 1][1]) } : null;
  };
  const objective = level === undefined ? null : segment(model.objective[0], model.objective[1], level);

  return (
    <svg className="simplex-graph" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Graph of ${model.names[0]} and ${model.names[1]}`}>
      {region && <polygon points={points.map((p) => `${x(p[0])},${y(p[1])}`).join(" ")} className="region" />}
      <line x1={PAD} y1={H - PAD} x2={W - 8} y2={H - PAD} className="axis" />
      <line x1={PAD} y1={H - PAD} x2={PAD} y2={8} className="axis" />
      <text x={W - 8} y={H - 12} textAnchor="end">{model.names[0]}</text>
      <text x={8} y={16}>{model.names[1]}</text>
      {model.rows.slice(0, drawn).map((r, i) => {
        const s = segment(r.a[0], r.a[1], r.b);
        return s && <g key={i} className="step-in"><line {...s} className="limit" /><text x={s.x1 + 6} y={s.y1 - 4}>{i + 1}</text></g>;
      })}
      {objective && <line {...objective} className="goal" />}
      {path.length > 1 && <polyline points={path.map((p) => `${x(p[0])},${y(p[1])}`).join(" ")} className="walk" />}
      {region && points.map((p, i) => <circle key={i} cx={x(p[0])} cy={y(p[1])} r={3.5} className="corner" />)}
      {here && (
        <g className="here" style={{ transform: `translate(${x(here[0])}px, ${y(here[1])}px)` }}>
          <circle r={8} />
          <text x={11} y={-9}>({+here[0].toFixed(2)}, {+here[1].toFixed(2)})</text>
        </g>
      )}
    </svg>
  );
}
