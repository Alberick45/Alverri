// The Simplex method worked in plain arithmetic, one tableau at a time.
export type Model = { max: boolean; names: string[]; objective: number[]; rows: { a: number[]; b: number }[] };
export type Tableau = {
  basis: number[]; rows: number[][]; rhs: number[]; z: number[]; net: number[]; value: number;
  enter: number | null; leave: number | null; ratios: (number | null)[]; point: number[];
};
export type Solution = { columns: string[]; costs: number[]; steps: Tableau[]; status: "optimal" | "unbounded" | "stopped"; multiple: boolean };

const EPS = 1e-9;
const MAX_STEPS = 50;

function side(text: string, names: string[]): Map<string, number> {
  const out = new Map<string, number>();
  const term = /([+-]?)\s*(\d+(?:\.\d+)?(?:\/\d+)?)?\s*\*?\s*([a-zA-Z]\d*)/g;
  const rest = text.replace(term, (_, sign: string, amount: string | undefined, name: string) => {
    const [top, bottom = "1"] = (amount ?? "1").split("/");
    out.set(name, (out.get(name) ?? 0) + (sign === "-" ? -1 : 1) * (Number(top) / Number(bottom)));
    if (!names.includes(name)) names.push(name);
    return "";
  });
  if (rest.trim()) throw new Error(`I could not read "${text.trim()}".`);
  return out;
}

/** Reads a model typed or pasted as text, including TeX such as 2x_1 + 4x_2 \le 80. */
export function parseModel(text: string): Model {
  const lines = text
    .replace(/\\text\s*\{([^}]*)\}/g, " $1 ").replace(/_\{?(\d+)\}?/g, "$1")
    .replace(/\\leq?(?![a-z])|≤|=</g, "<=").replace(/\\geq?(?![a-z])|≥|=>/g, ">=")
    .replace(/[$\\{}]/g, " ").replace(/[−–]/g, "-")
    .split(/\n|;/).map((l) => l.replace(/^\s*(subject to|s\.t\.?|constraint\s*\d*)\s*:?/i, "").trim()).filter(Boolean);

  const names: string[] = [];
  let max: boolean | null = null;
  let objective = new Map<string, number>();
  const rows: { a: Map<string, number>; b: number }[] = [];
  for (const line of lines) {
    const goal = line.match(/^(max|min)[a-z]*\b\s*(?:z\s*)?=?\s*(.+)$/i);
    if (goal) { max = goal[1].toLowerCase() === "max"; objective = side(goal[2], names); continue; }
    if (/^([a-z]\d*\s*,?\s*)+>=\s*0$/i.test(line)) continue;
    const rule = line.match(/^(.+?)(<=|>=|=)\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (!rule) throw new Error(`I could not read "${line}".`);
    if (rule[2] !== "<=" || Number(rule[3]) < 0) {
      throw new Error("This stepper handles <= limits with a right side of 0 or more. >= and = need artificial variables, which it does not do yet.");
    }
    rows.push({ a: side(rule[1], names), b: Number(rule[3]) });
  }
  if (max === null) throw new Error("Start one line with Max or Min, for example: Max Z = 100x1 + 80x2");
  if (!rows.length) throw new Error("Add at least one limit, for example: 2x1 + 4x2 <= 80");
  if (names.length > 8 || rows.length > 8) throw new Error("Up to 8 variables and 8 limits.");
  const vector = (m: Map<string, number>) => names.map((n) => m.get(n) ?? 0);
  return { max, names, objective: vector(objective), rows: rows.map((r) => ({ a: vector(r.a), b: r.b })) };
}

export function solve(model: Model): Solution {
  const n = model.names.length, m = model.rows.length;
  const columns = [...model.names, ...model.rows.map((_, i) => `s${i + 1}`)];
  const costs = [...model.objective.map((c) => (model.max ? c : -c)), ...Array<number>(m).fill(0)];
  let rows = model.rows.map((r, i) => [...r.a, ...Array.from({ length: m }, (_, j) => (i === j ? 1 : 0))]);
  let rhs = model.rows.map((r) => r.b);
  const basis = model.rows.map((_, i) => n + i);
  const steps: Tableau[] = [];

  for (let turn = 0; turn < MAX_STEPS; turn++) {
    const z = columns.map((_, j) => rows.reduce((sum, row, i) => sum + costs[basis[i]] * row[j], 0));
    const net = columns.map((_, j) => costs[j] - z[j]);
    const value = rhs.reduce((sum, b, i) => sum + costs[basis[i]] * b, 0) * (model.max ? 1 : -1);
    const point = model.names.map((_, j) => { const i = basis.indexOf(j); return i < 0 ? 0 : rhs[i]; });
    // after a while take the first improving column instead of the best one, which cannot loop
    let enter: number | null = null;
    for (let j = 0; j < net.length; j++) {
      if (net[j] > EPS && (enter === null || (turn < n + m && net[j] > net[enter]))) enter = j;
    }
    const ratios = rows.map((row, i) => (enter !== null && row[enter] > EPS ? rhs[i] / row[enter] : null));
    let leave: number | null = null;
    ratios.forEach((r, i) => {
      if (r === null) return;
      const best = leave === null ? Infinity : ratios[leave]!;
      if (r < best - EPS || (r < best + EPS && leave !== null && basis[i] < basis[leave])) leave = i;
    });
    steps.push({ basis: [...basis], rows: rows.map((r) => [...r]), rhs: [...rhs], z, net, value, enter, leave, ratios, point });
    if (enter === null) {
      const multiple = net.some((v, j) => !basis.includes(j) && Math.abs(v) < EPS);
      return { columns, costs, steps, status: "optimal", multiple };
    }
    if (leave === null) return { columns, costs, steps, status: "unbounded", multiple: false };

    const col: number = enter, out: number = leave;
    const pivot = rows[out][col];
    const newRow = rows[out].map((v) => v / pivot), newB = rhs[out] / pivot;
    rhs = rhs.map((b, i) => (i === out ? newB : b - rows[i][col] * newB));
    rows = rows.map((row, i) => (i === out ? newRow : row.map((v, j) => v - row[col] * newRow[j])));
    basis[out] = col;
  }
  return { columns, costs, steps, status: "stopped", multiple: false };
}

/** 0.333333 as 1/3 */
export function show(value: number): string {
  if (Math.abs(value) < EPS) return "0";
  for (let d = 1; d <= 1000; d++) {
    const top = Math.round(value * d);
    if (Math.abs(value - top / d) < 1e-9) return d === 1 ? String(top) : `${top}/${d}`;
  }
  return value.toFixed(3);
}
