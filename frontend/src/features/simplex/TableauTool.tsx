import { useMemo, useState } from "react";
import { Controls, useStepper } from "../interact/Stepper";
import { ModelInput } from "../interact/ModelInput";
import { frames, type Frame } from "./frames";
import { Graph } from "./Graph";
import type { Model } from "./solve";

const same = (typed: string, answer: string) => typed.replace(/\s/g, "") === answer.replace(/\s/g, "");

/** The table as it stands. When `mine` is on, the new cells are boxes for you to fill. */
function Table({ frame, mine }: { frame: Frame; mine: boolean }) {
  const [typed, setTyped] = useState<Record<string, string>>({});
  if (!frame.grid) return null;
  return (
    <div className="md">
      <table>
        <tbody>
          {frame.grid.map((row, r) => (
            <tr key={r}>
              {row.map((text, c) => {
                const key = `${r},${c}`, fresh = frame.fresh.includes(key);
                const pivot = frame.col === c && frame.row === r;
                const cls = [pivot ? "pivot" : frame.col === c || frame.row === r ? "lit" : "", fresh ? "fresh" : ""].join(" ").trim();
                const body = mine && fresh
                  ? <input className={`cell ${typed[key] ? (same(typed[key], text) ? "right" : "wrong") : ""}`} aria-label={`${frame.grid![r][1] || "heading"}, ${frame.grid![0][c]}`} value={typed[key] ?? ""} onChange={(e) => setTyped({ ...typed, [key]: e.target.value })} />
                  : text;
                return r === 0 ? <th key={c} className={cls}>{body}</th> : <td key={c} className={cls}>{body}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Walk({ model }: { model: Model }) {
  const all = useMemo(() => frames(model).frames, [model]);
  const stepper = useStepper(all.length);
  const [mine, setMine] = useState(false);
  const [shownAt, setShownAt] = useState(-1); // the step whose working you asked to see
  const frame = all[stepper.at];
  const path = all.slice(0, stepper.at + 1).map((f) => f.point).filter((p, i, list) => i === 0 || p.join() !== list[i - 1].join());

  return (
    <>
      <Controls stepper={stepper} length={all.length} />
      {frame.grid && <label className="rate-row"><input type="checkbox" checked={mine} onChange={(e) => { setMine(e.target.checked); setShownAt(-1); }} /> Let me fill in the new cells</label>}
      <div key={stepper.at} className="step-in">
        <h4>{frame.title}</h4>
        <p>{frame.say}</p>
        <Table frame={frame} mine={mine} />
        {frame.work.length > 0 && (mine && frame.fresh.length > 0 && shownAt !== stepper.at
          ? <button type="button" className="btn-ghost" onClick={() => setShownAt(stepper.at)}>Show the working</button>
          : <ul className="note-list">{frame.work.map((line, i) => <li key={i}>{line}</li>)}</ul>)}
      </div>
      {/* the graph joins once there is a starting point to show on it */}
      {model.names.length === 2 && stepper.at >= 4 + model.rows.length && <Graph model={model} path={path} />}
    </>
  );
}

export function TableauTool({ found }: { found?: string | null }) {
  const [model, setModel] = useState<Model | null>(null);
  return (
    <>
      <p>Type a problem, then watch the table being drawn and filled, one step at a time.</p>
      <ModelInput onModel={setModel} found={found} />
      {model && <Walk key={JSON.stringify(model)} model={model} />}
    </>
  );
}
