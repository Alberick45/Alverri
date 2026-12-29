import { useState } from "react";
import { post } from "../../components/api";

export type Group = { name: string; course_id: number | null; files: { id: number; title: string; topics: boolean }[] };

/** A lone file with nothing to read (a stray worksheet) is not worth a course of its own. */
export const worthSorting = (g: Group) => g.files.length > 1 || g.files.some((f) => f.topics);

/** Courses guessed from your folder names. Fix a name, or give two the same name to merge them. */
export function OrganiseDrawer({ groups, onClose, onStarted }: { groups: Group[]; onClose: () => void; onStarted: () => void }) {
  const [rows, setRows] = useState(() => groups.map((g) => ({ name: g.name, on: worthSorting(g) })));
  const [err, setErr] = useState<string | null>(null);
  const change = (index: number, patch: Partial<{ name: string; on: boolean }>) => setRows((all) => all.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  const chosen = groups.map((g, i) => ({ name: rows[i].name.trim(), file_ids: g.files.map((f) => f.id), on: rows[i].on })).filter((g) => g.on && g.name);

  async function start() {
    setErr(null);
    try { await post("/api/tree/organise", { groups: chosen }); onStarted(); }
    catch (e) { setErr((e as Error).message); }
  }

  return (
    <div className="drawer-backdrop" role="dialog" aria-modal="true" aria-label="Sort files into courses" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <aside className="drawer-panel">
        <div className="drawer-head">
          <div><h3 className="panel-title">Sort files into courses</h3><p className="panel-sub">Guessed from your folder names. Fix any name, give two the same name to merge them, or untick what isn't a course.</p></div>
          <button className="btn-danger" type="button" autoFocus onClick={onClose}>Close</button>
        </div>
        {err && <p className="banner banner-error" role="alert">{err}</p>}
        <button type="button" className="btn-primary" disabled={!chosen.length} onClick={start}>Sort {chosen.reduce((n, g) => n + g.file_ids.length, 0)} files into {new Set(chosen.map((g) => g.name.toLowerCase())).size} courses</button>
        <div className="outline-list">
          {groups.map((g, i) => (
            <div key={g.name} className="organise-row">
              <input type="checkbox" aria-label={`Include ${g.name}`} checked={rows[i].on} onChange={(e) => change(i, { on: e.target.checked })} />
              <input className="input" aria-label={`Course name for ${g.name}`} value={rows[i].name} onChange={(e) => change(i, { name: e.target.value })} />
              <details><summary>{g.files.length} file{g.files.length === 1 ? "" : "s"}{g.course_id ? " · existing course" : ""}</summary>
                <ul className="note-list">{g.files.map((f) => <li key={f.id}>{f.title}</li>)}</ul>
              </details>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
