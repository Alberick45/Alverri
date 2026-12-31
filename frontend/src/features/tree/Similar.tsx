import { useEffect, useState } from "react";
import { api, post } from "../../components/api";

type Side = { id: number; title: string; note: string };
type Pair = { a: Side; b: Side };
type Found = { courses: Pair[]; topics: Pair[] };

/** Offers to merge what looks like the same course or topic twice. Nothing changes until you say. */
export function Similar({ onChanged }: { onChanged: () => void }) {
  const [found, setFound] = useState<Found>({ courses: [], topics: [] });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () => api<Found>("/api/tree/similar").then(setFound).catch((e) => setMsg(e.message));
  useEffect(() => { load(); }, []);

  async function act(path: string, kind: "course" | "topic", keep: Side, drop: Side) {
    if (path === "merge" && !window.confirm(`Move everything from “${drop.title}” into “${keep.title}” and archive “${drop.title}”? A backup is saved first.`)) return;
    setBusy(true); setMsg("");
    try {
      await post(`/api/tree/similar/${path}`, { kind, keep: keep.id, drop: drop.id });
      await load(); onChanged();
    } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  }
  const total = found.courses.length + found.topics.length;
  if (!total && !msg) return null;

  const rows = (kind: "course" | "topic", pairs: Pair[]) => pairs.map(({ a, b }) => (
    <li key={`${kind}${a.id}-${b.id}`} className="similar-row">
      <span><strong>{a.title}</strong> <small>({a.note})</small> and <strong>{b.title}</strong> <small>({b.note})</small></span>
      <span className="rate-row">
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => act("merge", kind, a, b)}>Keep “{a.title}”</button>
        <button type="button" className="btn-ghost" disabled={busy} onClick={() => act("merge", kind, b, a)}>Keep “{b.title}”</button>
        <button type="button" className="btn-ghost" disabled={busy} onClick={() => act("different", kind, a, b)}>Not the same</button>
      </span>
    </li>
  ));

  return (
    <details className="similar-box">
      <summary>Possible duplicates: {found.courses.length} courses, {found.topics.length} topics</summary>
      {msg && <div className="banner banner-error" role="status">{msg}</div>}
      <ul>{rows("course", found.courses)}{rows("topic", found.topics)}</ul>
    </details>
  );
}
