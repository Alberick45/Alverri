import { useMemo, useState } from "react";
import { Controls, useStepper } from "../interact/Stepper";
import { ModelInput } from "../interact/ModelInput";
import { corners, Graph } from "./Graph";
import { show, type Model } from "./solve";

type Frame = { title: string; say: string; work: string[]; drawn: number; region: boolean; path?: number[][]; level?: number };

function frames(model: Model): Frame[] {
  const [a, b] = model.names;
  const out: Frame[] = [{ title: "Set up the axes", say: `${a} runs along the bottom and ${b} up the side. Neither can be negative, so only this quarter is needed.`, work: [], drawn: 0, region: false }];
  model.rows.forEach((r, i) => out.push({
    title: `Draw limit ${i + 1}`, say: "Pretend the limit is exactly met. Find where that line crosses each axis and join the two points.",
    work: [
      r.a[1] ? `Put ${a} = 0: ${b} = ${show(r.b)} ÷ ${show(r.a[1])} = ${show(r.b / r.a[1])}` : `This line is upright at ${a} = ${show(r.b / r.a[0])}`,
      r.a[0] ? `Put ${b} = 0: ${a} = ${show(r.b)} ÷ ${show(r.a[0])} = ${show(r.b / r.a[0])}` : `This line is flat at ${b} = ${show(r.b / r.a[1])}`,
    ], drawn: i + 1, region: false,
  }));
  const drawn = model.rows.length;
  const points = corners(model);
  const z = (p: number[]) => model.objective[0] * p[0] + model.objective[1] * p[1];
  out.push({ title: "Shade the feasible region", say: "Keep the side of each line that obeys the limit (try the point 0, 0). The shaded part obeys all of them at once.", work: [], drawn, region: true });
  points.forEach((p, i) => out.push({
    title: `Test corner ${i + 1}`, say: "The best answer is always at a corner, so put each corner into Z.",
    work: [`(${show(p[0])}, ${show(p[1])}): Z = ${show(model.objective[0])}×${show(p[0])} + ${show(model.objective[1])}×${show(p[1])} = ${show(z(p))}`],
    drawn, region: true, path: points.slice(0, i + 1), level: z(p),
  }));
  const best = points.reduce((top, p) => ((model.max ? z(p) > z(top) : z(p) < z(top)) ? p : top), points[0]);
  out.push({
    title: "Choose the best corner", say: `${model.max ? "The largest" : "The smallest"} Z wins. The dashed line is Z at that value: it only just touches the region.`,
    work: [`${a} = ${show(best[0])}, ${b} = ${show(best[1])}, Z = ${show(z(best))}`], drawn, region: true, path: [best], level: z(best),
  });
  return out;
}

function Walk({ model }: { model: Model }) {
  const all = useMemo(() => frames(model), [model]);
  const stepper = useStepper(all.length);
  const frame = all[stepper.at];
  return (
    <>
      <Controls stepper={stepper} length={all.length} />
      <div key={stepper.at} className="step-in">
        <h4>{frame.title}</h4>
        <p>{frame.say}</p>
        <ul className="note-list">{frame.work.map((line) => <li key={line}>{line}</li>)}</ul>
      </div>
      <Graph model={model} drawn={frame.drawn} region={frame.region} path={frame.path} level={frame.level} />
    </>
  );
}

/** A graph needs exactly two variables and a region that closes. */
function fits(model: Model) {
  if (model.names.length !== 2) throw new Error("A graph can only show two variables.");
  if ([0, 1].some((k) => !model.rows.some((r) => r.a[k] > 0))) throw new Error("This region is not closed: add a limit on each variable.");
}

export function GraphicalTool({ found }: { found?: string | null }) {
  const [model, setModel] = useState<Model | null>(null);
  return (
    <>
      <p>Type a problem with two variables, then watch the graph being built.</p>
      <ModelInput onModel={setModel} check={fits} found={found} />
      {model && <Walk key={JSON.stringify(model)} model={model} />}
    </>
  );
}
