import { useEffect, useState } from "react";
import { api, post } from "../../components/api";

type Item = { key: string; title: string; why: string; topic_id: number | null; task_id: number | null };

/** What needs attention but is not in today's plan. Folded until you want it. */
export function Waiting({ onAdded, version, done }: { onAdded: () => void; version?: unknown; done?: boolean }) {
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState("");
  const load = () => api<Item[]>("/api/life/waiting").then(setItems).catch(() => setItems([]));
  useEffect(() => { load(); }, [version]);
  if (!items.length) return null;
  const take = (i: Item) => post("/api/life/waiting/add", { title: i.title, topic_id: i.topic_id, task_id: i.task_id })
    .then(() => { setError(""); load(); onAdded(); }).catch((e) => setError(e.message));

  return (
    <details className="fold panel-fold" open={done}>
      <summary>Waiting for your time ({items.length})</summary>
      {done && <p className="panel-sub">Finished today's plan? Take one more only if you have the energy.</p>}
      {error && <p className="banner banner-error" role="status">{error}</p>}
      <ul className="waiting-list">
        {items.map((i) => (
          <li key={i.key}>
            <span><strong>{i.title}</strong><small>{i.why}</small></span>
            <button type="button" className="btn-ghost" onClick={() => take(i)}>Add to today</button>
          </li>
        ))}
      </ul>
    </details>
  );
}
