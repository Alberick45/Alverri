import { useState } from "react";
import { Markdown } from "../notes/NoteView";
import type { Sample } from "./content";
import { Controls, useStepper } from "./Stepper";

export function Samples({ samples }: { samples: Sample[] }) {
  const [at, setAt] = useState(0);
  const [open, setOpen] = useState(false);
  const item = samples[at];
  const go = (to: number) => { setAt(to); setOpen(false); };
  return (
    <>
      <p>{item.kind === "example" ? "Worked example" : "Exercise"} {at + 1} of {samples.length}, from {item.file}, page {item.page}. Read straight from the file, so some layout is lost.</p>
      <div className="passage sample">{item.problem}</div>
      <div className="rate-row">
        {item.solution && <button type="button" className="btn-secondary" onClick={() => setOpen(!open)}>{open ? "Hide the solution" : "Try it first, then show the solution"}</button>}
        {!item.solution && <span>{item.kind === "example" ? "The working is part of the text above." : "The book gives no solution here."}</span>}
        <button type="button" className="btn-ghost" disabled={at === 0} onClick={() => go(at - 1)}>Previous</button>
        <button type="button" className="btn-ghost" disabled={at === samples.length - 1} onClick={() => go(at + 1)}>Next</button>
      </div>
      {open && <div className="passage sample step-in">{item.solution}</div>}
    </>
  );
}

function OneList({ items }: { items: string[] }) {
  const stepper = useStepper(items.length + 1);
  return (
    <>
      <Controls stepper={stepper} length={items.length + 1} />
      <p>{stepper.at < items.length ? "What comes next? Say it, then press Next." : "That is every step."}</p>
      {items.slice(0, stepper.at).map((item, i) => <div key={i} className="check step-in"><strong>{i + 1}</strong><Markdown text={item} /></div>)}
    </>
  );
}

export function StepThrough({ lists }: { lists: string[][] }) {
  const [at, setAt] = useState(0);
  return (
    <>
      {lists.length > 1 && <div className="rate-row">{lists.map((_, i) => <button key={i} type="button" className={i === at ? "btn-secondary" : "btn-ghost"} onClick={() => setAt(i)}>List {i + 1}</button>)}</div>}
      <OneList key={at} items={lists[at]} />
    </>
  );
}

const plain = (text: string) => text.replace(/[*$\\\s]/g, "").toLowerCase();

/** Every other cell below the heading is left for you to fill. */
function OneTable({ table }: { table: string[][] }) {
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [shown, setShown] = useState(false);
  return (
    <>
      <p>Fill the gaps. A box turns green when it matches.</p>
      <div className="md">
        <table>
          <tbody>
            {table.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => {
                  const key = `${r},${c}`, gap = r > 0 && c > 0 && (r + c) % 2 === 0 && cell !== "";
                  if (r === 0) return <th key={c}><Markdown text={cell} /></th>;
                  return (
                    <td key={c}>
                      {!gap || shown ? <Markdown text={cell} /> : <input className={`cell ${typed[key] ? (plain(typed[key]) === plain(cell) ? "right" : "wrong") : ""}`} aria-label={`${row[0]}, ${table[0][c]}`} value={typed[key] ?? ""} onChange={(e) => setTyped({ ...typed, [key]: e.target.value })} />}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="btn-ghost" onClick={() => setShown(!shown)}>{shown ? "Hide the answers" : "Show the answers"}</button>
    </>
  );
}

export function FillTable({ tables }: { tables: string[][][] }) {
  const [at, setAt] = useState(0);
  return (
    <>
      {tables.length > 1 && <div className="rate-row">{tables.map((_, i) => <button key={i} type="button" className={i === at ? "btn-secondary" : "btn-ghost"} onClick={() => setAt(i)}>Table {i + 1}</button>)}</div>}
      <OneTable key={at} table={tables[at]} />
    </>
  );
}
