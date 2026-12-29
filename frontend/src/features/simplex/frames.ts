// The whole method as small frames: from the problem, through drawing the table, to the answer.
import { show, solve, type Model, type Solution, type Tableau } from "./solve";

export type Frame = {
  title: string; say: string; work: string[];
  grid: string[][] | null;   // row 0 is the heading; "" is a cell not filled in yet
  fresh: string[];           // "row,column" of cells written in this frame
  col: number | null; row: number | null;  // highlighted grid column and row
  point: number[];
};

const FIRST = 3; // grid columns: Cb, Basis, bi, then one per variable, then Ratio
const num = (v: number) => (v < 0 ? `(${show(v)})` : show(v));

function sum(model: Model, coefficients: number[]): string {
  const parts = coefficients.map((c, j) => (c === 0 ? "" : `${c < 0 ? "- " : "+ "}${Math.abs(c) === 1 ? "" : show(Math.abs(c))}${model.names[j]}`)).filter(Boolean);
  return parts.join(" ").replace(/^\+ /, "") || "0";
}

export function frames(model: Model): { frames: Frame[]; solution: Solution } {
  const solution = solve(model);
  const { columns, costs, steps } = solution;
  const m = model.rows.length;
  const zRow = m + 1, netRow = m + 2, ratioCol = FIRST + columns.length;
  const origin = model.names.map(() => 0);
  const out: Frame[] = [];
  let grid: string[][] | null = null;
  let point = origin;

  function add(title: string, say: string, work: string[] = [], writes: [number, number, string][] = [], mark: { col?: number; row?: number } = {}) {
    if (grid) for (const [r, c, text] of writes) grid[r][c] = text;
    out.push({ title, say, work, grid: grid && grid.map((r) => [...r]), fresh: writes.map(([r, c]) => `${r},${c}`), col: mark.col ?? null, row: mark.row ?? null, point });
  }

  const blank = () => {
    const g = Array.from({ length: m + 3 }, () => Array<string>(ratioCol + 1).fill(""));
    ["Cb", "Basis", "bi", ...columns, "Ratio"].forEach((name, c) => (g[0][c] = name));
    g[zRow][1] = "Zj";
    g[netRow][1] = "Cj - Zj";
    return g;
  };
  const heading = (): [number, number, string][] => columns.map((c, j) => [0, FIRST + j, `${show(costs[j])} (${c})`]);

  /** Zj and Cj - Zj, each shown as its own sum. */
  function totals(t: Tableau) {
    const value = (values: number[]) => values.reduce((s, v, i) => s + costs[t.basis[i]] * v, 0);
    const working = (label: string, values: number[]) => `${label}: ${values.map((v, i) => `${num(costs[t.basis[i]])} × ${num(v)}`).join(" + ")} = ${show(value(values))}`;
    add("Work out the Zj row", "For each column: multiply every row's Cb by the number beside it in that column, then add them up.",
      [working("bi", t.rhs), ...columns.map((c, j) => working(c, t.rows.map((r) => r[j])))],
      [[zRow, 2, show(value(t.rhs))], ...columns.map((_, j): [number, number, string] => [zRow, FIRST + j, show(t.z[j])])], { row: zRow });
    add("Work out Cj - Zj", "Take the number at the top of the column (Cj) and subtract the Zj under it. A positive result means bringing that variable in still raises Z.",
      columns.map((c, j) => `${c}: ${num(costs[j])} - ${num(t.z[j])} = ${show(t.net[j])}`),
      columns.map((_, j): [number, number, string] => [netRow, FIRST + j, show(t.net[j])]), { row: netRow });
  }

  add("Read the problem", `${model.max ? "Make Z as large" : "Make Z as small"} as possible without breaking any limit.`,
    [`${model.max ? "Max" : "Min"} Z = ${sum(model, model.objective)}`, ...model.rows.map((r) => `${sum(model, r.a)} <= ${show(r.b)}`)]);
  add("Turn each limit into an equation", "A table can only hold equations. So each <= limit gets its own slack variable: the part of the limit that is not used.",
    [...model.rows.map((r, i) => `${sum(model, r.a)} <= ${show(r.b)}  becomes  ${sum(model, r.a)} + s${i + 1} = ${show(r.b)}`),
      `${model.max ? "" : "Min Z is solved as Max of -Z. "}Slack earns nothing, so it is added to Z with 0.`]);

  grid = blank();
  add("Draw the empty table", `Draw one column for every variable (${columns.join(", ")}) and one row for every equation (${m}). Add Cb, Basis and bi on the left, Ratio on the right, and two rows underneath: Zj and Cj - Zj.`);
  add("Write Cj along the top", "Above each variable write how much one unit of it adds to Z. These never change.",
    columns.map((c, j) => `${c}: ${show(costs[j])}`), heading());
  model.rows.forEach((r, i) => {
    const values = steps[0].rows[i];
    add(`Fill row ${i + 1} from equation ${i + 1}`, "Copy the number in front of each variable into its column. A variable that is not in the equation gets 0. The right side goes under bi.",
      [`${sum(model, r.a)} + s${i + 1} = ${show(r.b)}`, ...columns.map((c, j) => `${c}: ${show(values[j])}`), `bi: ${show(r.b)}`],
      [[i + 1, 2, show(r.b)], ...values.map((v, j): [number, number, string] => [i + 1, FIRST + j, show(v)])], { row: i + 1 });
  });
  add("Choose the starting basis", `Start with nothing made (${model.names.join(" = ")} = 0). Then each slack equals its whole limit, so the slacks are the basis. Cb is the Cj of the variable in the basis: 0 for a slack.`,
    model.rows.map((r, i) => `Row ${i + 1}: s${i + 1} = ${show(r.b)}, Cb = 0`),
    model.rows.flatMap((_, i): [number, number, string][] => [[i + 1, 1, `s${i + 1}`], [i + 1, 0, "0"]]));
  totals(steps[0]);

  steps.forEach((t, k) => {
    point = t.point;
    const answer = [...model.names.map((n, j) => `${n} = ${show(t.point[j])}`), `Z = ${show(t.value)}`];
    if (t.enter === null) {
      add("Stop: this is the answer", `No Cj - Zj is positive, so nothing else can raise Z.${solution.multiple ? " One variable outside the basis has 0, so another mix gives the same Z." : ""} Read each value from the bi column; variables not in the basis are 0.`, answer);
      return;
    }
    const col = FIRST + t.enter, name = columns[t.enter];
    add(`Pick the entering column: ${name}`, `Choose the biggest positive Cj - Zj. Here it is ${show(t.net[t.enter])}, so ${name} comes into the basis.`, [], [], { col });
    add("Do the ratio test", `Divide each bi by the number in the ${name} column. Skip rows where that number is 0 or negative.`,
      t.ratios.map((r, i) => `${columns[t.basis[i]]} row: ${r === null ? `skipped (${show(t.rows[i][t.enter!])})` : `${show(t.rhs[i])} ÷ ${show(t.rows[i][t.enter!])} = ${show(r)}`}`),
      t.ratios.map((r, i): [number, number, string] => [i + 1, ratioCol, r === null ? "-" : show(r)]), { col });
    if (t.leave === null) {
      add("Stop: no limit holds it back", `No row can be divided, so ${name} can grow for ever and Z has no best value. A limit is probably missing.`, [], [], { col });
      return;
    }
    const out_ = t.leave, pivot = t.rows[out_][t.enter], gone = columns[t.basis[out_]];
    add(`The leaving row is ${gone}`, `It has the smallest ratio, so it runs out first. Where its row meets the ${name} column is the pivot: ${show(pivot)}.`, [], [], { col, row: out_ + 1 });

    const next = steps[k + 1], factor = t.rows.map((r) => r[t.enter!]);
    const values = (i: number): [number, number, string][] => [[i + 1, 2, show(next.rhs[i])], ...next.rows[i].map((v, j): [number, number, string] => [i + 1, FIRST + j, show(v)])];
    const labels = ["bi", ...columns];
    grid = blank();
    heading().forEach(([r, c, text]) => (grid![r][c] = text));
    point = next.point;
    add("Start the next table", `Same columns. ${name} takes the place of ${gone} in the basis, with its own Cj as Cb.`,
      [], next.basis.flatMap((b, i): [number, number, string][] => [[i + 1, 0, show(costs[b])], [i + 1, 1, columns[b]]]));
    add(`Fill the ${name} row first`, `Divide the whole old ${gone} row by the pivot ${show(pivot)}. This puts a 1 where the pivot was.`,
      [t.rhs[out_], ...t.rows[out_]].map((v, n) => `${labels[n]}: ${num(v)} ÷ ${num(pivot)} = ${show(v / pivot)}`), values(out_), { row: out_ + 1 });
    t.rows.forEach((old, i) => {
      if (i === out_) return;
      const fresh = [next.rhs[out_], ...next.rows[out_]];
      add(`Fill the ${columns[next.basis[i]]} row`, `New row = old row - (${show(factor[i])}) × new ${name} row. ${show(factor[i])} is this row's old number in the ${name} column, so that column becomes 0.`,
        [t.rhs[i], ...old].map((v, n) => `${labels[n]}: ${num(v)} - ${num(factor[i])} × ${num(fresh[n])} = ${show(v - factor[i] * fresh[n])}`), values(i), { row: i + 1 });
    });
    totals(next);
  });
  return { frames: out, solution };
}
