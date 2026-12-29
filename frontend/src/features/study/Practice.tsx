import { useEffect, useState } from "react";
import { api } from "../../components/api";

type Item = { item: string; done: boolean; custom: boolean };

const WORK = ["Clear main point", "Evidence or example included", "Problem and user need are named", "Checked against sources"];

/** Tasks for this topic only, built from its subtopics, pages and cards. Ticks are saved. */
export function Practice({ topicId }: { topicId: number }) {
  const [items, setItems] = useState<Item[]>([]);
  const [mine, setMine] = useState("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { api<Item[]>(`/api/study/practice/${topicId}`).then(setItems).catch((e) => setErr(e.message)); }, [topicId]);

  async function save(entry: Item) {
    setErr(null);
    try { await api("/api/study/practice", { method: "PUT", body: JSON.stringify({ topic_id: topicId, ...entry }) }); }
    catch (e) { setErr((e as Error).message); return false; }
    return true;
  }
  async function toggle(index: number) {
    const entry = { ...items[index], done: !items[index].done };
    if (await save(entry)) setItems((all) => all.map((x, i) => (i === index ? entry : x)));
  }
  async function add(e: React.FormEvent) {
    e.preventDefault();
    const entry = { item: mine.trim(), done: false, custom: true };
    if (entry.item && (await save(entry))) { setItems((all) => [...all.filter((x) => x.item !== entry.item), entry]); setMine(""); }
  }

  return (
    <section className="panel">
      <div className="panel-header">
        <div><h3 className="panel-title">Practice for this topic</h3><p className="panel-sub">{items.filter((i) => i.done).length} of {items.length} done</p></div>
      </div>
      {err && <p className="banner banner-error" role="alert">{err}</p>}
      <div className="check-list">
        {items.map((x, i) => <label key={x.item}><input type="checkbox" checked={x.done} onChange={() => toggle(i)} /><span>{x.item}</span></label>)}
      </div>
      <form className="rate-row" onSubmit={add}>
        <input className="input task-input" aria-label="Your own practice task" placeholder="Add your own task" value={mine} onChange={(e) => setMine(e.target.value)} />
        <button type="submit" className="btn-secondary">Add</button>
      </form>
      <details className="add-card">
        <summary>Checking your own writing or design?</summary>
        <ul className="note-list">{WORK.map((w) => <li key={w}>{w}</li>)}</ul>
      </details>
    </section>
  );
}
