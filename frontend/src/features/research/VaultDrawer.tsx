import { useState } from "react";
import { post } from "../../components/api";

type Item = { id: string; kind: "source" | "note" | "file"; title: string; url: string };
type Topic = { id: string; title: string; items: Item[] };
type Result = { topics: number; sources: number; notes: number; already: number; backup: string };

/** Research from the old vault app. You see it all first; nothing is added until you press the button. */
export function VaultDrawer({ onClose, onAdded }: { onClose: () => void; onAdded: (message: string) => void }) {
  const [path, setPath] = useState("");
  const [topics, setTopics] = useState<Topic[] | null>(null);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function run(work: () => Promise<void>) {
    setBusy(true); setErr(null);
    try { await work(); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }
  const choose = () => run(async () => { const r = await post<{ path: string | null }>("/api/vault/pick", {}); if (r.path) setPath(r.path); });
  const read = () => run(async () => { setTopics(await post<Topic[]>("/api/vault/preview", { path })); setOff(new Set()); });
  const all = topics?.flatMap((t) => t.items) ?? [];
  const chosen = all.filter((i) => !off.has(i.id));
  function set(items: Item[], on: boolean) {
    setOff((current) => { const next = new Set(current); items.forEach((i) => (on ? next.delete(i.id) : next.add(i.id))); return next; });
  }
  const add = () => run(async () => {
    const r = await post<Result>("/api/vault/apply", { path, item_ids: chosen.map((i) => i.id) });
    onAdded(`Added ${r.sources} sources and ${r.notes} notes (attached files are in your Alverri files folder), ${r.topics} of the topics new${r.already ? `, skipped ${r.already} you already had` : ""}. Your database was backed up first.`);
  });

  return (
    <div className="drawer-backdrop" role="dialog" aria-modal="true" aria-label="Import from Research Vault" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <aside className="drawer-panel">
        <div className="drawer-head">
          <div><h3 className="panel-title">Import from Research Vault</h3><p className="panel-sub">Choose the full backup (.json) or the alverri-import zip from the old app. It is only read.</p></div>
          <button className="btn-danger" type="button" autoFocus onClick={onClose}>Close</button>
        </div>
        {err && <p className="banner banner-error" role="alert">{err}</p>}
        <div className="rate-row">
          <input className="input task-input" aria-label="Path of the backup file" placeholder="Path to the .json or .zip file" value={path} onChange={(e) => setPath(e.target.value)} />
          <button type="button" className="btn-secondary" disabled={busy} onClick={choose}>Choose file</button>
          <button type="button" className="btn-secondary" disabled={busy || !path.trim()} onClick={read}>Show what's in it</button>
        </div>
        {busy && <p className="empty-note">Working...</p>}
        {topics && (
          <>
            <div className="rate-row">
              <button type="button" className="btn-primary" disabled={busy || !chosen.length} onClick={add}>Add {chosen.length} of {all.length} items</button>
              <button type="button" className="btn-ghost" onClick={() => set(all, chosen.length === 0)}>{chosen.length ? "Untick all" : "Tick all"}</button>
            </div>
            <div className="outline-list">
              {topics.map((t) => {
                const on = t.items.filter((i) => !off.has(i.id)).length;
                return (
                  <div key={t.id} className="organise-row">
                    <input type="checkbox" aria-label={`Include ${t.title}`} checked={on === t.items.length} ref={(box) => { if (box) box.indeterminate = on > 0 && on < t.items.length; }} onChange={() => set(t.items, on !== t.items.length)} />
                    <strong>{t.title}</strong>
                    <details><summary>{on} of {t.items.length} items</summary>
                      {t.items.map((i) => (
                        <label key={i.id}>
                          <input type="checkbox" checked={!off.has(i.id)} onChange={() => set([i], off.has(i.id))} />
                          <span>{i.title}<small> {i.kind === "source" ? i.url : i.kind}</small></span>
                        </label>
                      ))}
                    </details>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
