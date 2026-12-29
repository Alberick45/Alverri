import { useEffect, useState } from "react";
import { api, post } from "../../components/api";
import type { Resource } from "./types";

type Entry = { title: string; level: number; page_from: number; page_to: number; exists: boolean };

/** The file's own chapters and sections. Nothing is added until you press the button. */
export function FromFileDrawer({ file, courseId, onClose, onAdded }: { file: Resource; courseId: number | null; onClose: () => void; onAdded: (message: string) => void }) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [method, setMethod] = useState("");
  const [picked, setPicked] = useState<boolean[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api<{ entries: Entry[]; method: string }>(`/api/tree/from-file/${file.id}`)
      .then((r) => { setEntries(r.entries); setMethod(r.method); setPicked(r.entries.map(() => true)); })
      .catch((e) => setErr(e.message));
  }, [file.id]);

  /** Ticking a chapter ticks or clears its sections too. */
  function toggle(index: number) {
    const value = !picked[index];
    const next = [...picked];
    next[index] = value;
    if (entries![index].level === 0) for (let i = index + 1; i < entries!.length && entries![i].level > 0; i++) next[i] = value;
    setPicked(next);
  }
  async function add() {
    setBusy(true); setErr(null);
    try {
      const r = await post<{ added: number; reused: number }>(`/api/tree/from-file/${file.id}`, { course_id: courseId, entries: entries!.filter((_, i) => picked[i]) });
      onAdded(`Added ${r.added} topics from the file${r.reused ? `, linked ${r.reused} you already had` : ""}.`);
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }

  const count = picked.filter(Boolean).length;
  return (
    <div className="drawer-backdrop" role="dialog" aria-modal="true" aria-label="Topics from a file" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <aside className="drawer-panel">
        <div className="drawer-head">
          <div><h3 className="panel-title">Topics in {file.title}</h3><p className="panel-sub">{method ? `Read from the file's ${method}. Untick anything you don't want.` : err ? "" : "Reading the file. A long PDF takes about 10 seconds."}</p></div>
          <button className="btn-danger" type="button" autoFocus onClick={onClose}>Close</button>
        </div>
        {err && <p className="banner banner-error" role="alert">{err}</p>}
        {entries && (
          <>
            <button type="button" className="btn-primary" disabled={busy || !count} onClick={add}>{busy ? "Adding..." : `Add ${count} topics`}</button>
            <div className="outline-list">
              {entries.map((e, i) => (
                <label key={i} className={e.level ? "section" : "chapter"}>
                  <input type="checkbox" checked={!!picked[i]} onChange={() => toggle(i)} />
                  <span>{e.title}{e.exists && <em> (already in tree)</em>}</span>
                  <small>p. {e.page_from}{e.page_to > e.page_from ? `–${e.page_to}` : ""}</small>
                </label>
              ))}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
