import { useState } from "react";
import { post } from "../../components/api";
import { Discover, type Group } from "./Discover";

export type Level = "sure" | "possible" | "none";
export type Topic = { id: number; title: string; group: string };
export type Row = { url: string; title: string; kinds: string[]; topic_id: number | null; level: Level; why: string; on: boolean; about?: string };

const PAGE = 50;
const KINDS = [["all", "Everything"], ["bookmark", "Bookmarks"], ["history", "History"], ["youtube", "YouTube file"]] as const;
const LEVELS = [["sure", "Sure"], ["possible", "Possible"], ["none", "No match"]] as const;

type Props = { into: string; rows: Row[]; topics: Topic[]; setRows: (change: (all: Row[]) => Row[]) => void; onTopic: (t: Topic) => void; onError: (text: string) => void };

/** Go through what was found: narrow it down by source, topic or words, then move or tick many at once. */
export function LinkReview({ into, rows, topics, setRows, onTopic, onError }: Props) {
  const [kind, setKind] = useState("all");
  const [level, setLevel] = useState<Level | "all">(() => (rows.some((r) => r.level === "sure") ? "sure" : "all"));
  const [topic, setTopic] = useState("all");
  const [find, setFind] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [group, setGroup] = useState<Group | null>(null);

  const wanted = find.toLowerCase().split(" ").filter(Boolean);
  const narrowed = rows.filter((r) => (kind === "all" || r.kinds.includes(kind)) && wanted.every((w) => `${r.title} ${r.url}`.toLowerCase().includes(w)));
  const inLevel = narrowed.filter((r) => level === "all" || r.level === level);
  const members = new Set(group?.urls);
  const listed = group ? rows.filter((r) => members.has(r.url) && r.level !== "sure") : inLevel.filter((r) => topic === "all" || String(r.topic_id ?? 0) === topic);
  const shown = new Set(listed.map((r) => r.url));
  const ticked = listed.filter((r) => r.on).length;

  const counts = new Map<number, number>();
  inLevel.forEach((r) => counts.set(r.topic_id ?? 0, (counts.get(r.topic_id ?? 0) || 0) + 1));
  const byCount = topics.filter((t) => counts.has(t.id)).sort((a, b) => counts.get(b.id)! - counts.get(a.id)!);
  const groups = Array.from(new Set(topics.map((t) => t.group))).sort();

  const change = (url: string, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.url === url ? { ...r, ...patch } : r)));
  const tick = (on: boolean) => setRows((all) => all.map((r) => (shown.has(r.url) ? { ...r, on } : r)));
  const filed = (id: number | null): Partial<Row> => ({ topic_id: id, level: id ? "sure" : "none", why: id ? "moved by you" : "", on: true });

  async function move(value: string) {
    let id: number | null = Number(value) || null;
    if (value === "new") {
      const title = window.prompt("Name the new research topic", group?.name || find)?.trim();
      if (!title) return;
      try {
        const made = await post<{ id: number }>("/api/tree/topics", { title, kind: "research" });
        id = made.id;
        onTopic({ id, title, group: "Research" });
      } catch (e) { onError((e as Error).message); return; }
    }
    const moving = new Set(listed.filter((r) => r.on).map((r) => r.url));
    setRows((all) => all.map((r) => (moving.has(r.url) ? { ...r, ...filed(id) } : r)));
  }
  const reset = () => setLimit(PAGE);
  const leave = () => { setGroup(null); reset(); };

  const options = groups.map((g) => <optgroup key={g} label={g}>{topics.filter((t) => t.group === g).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</optgroup>);

  return (
    <>
      <div className="rate-row">
        <div className="tabs" role="group" aria-label="Where the link came from">
          {KINDS.map(([k, label]) => {
            const n = k === "all" ? rows.length : rows.filter((r) => r.kinds.includes(k)).length;
            return n > 0 && <button key={k} type="button" aria-pressed={kind === k} className={kind === k ? "on" : ""} onClick={() => { setKind(k); leave(); }}>{label} ({n})</button>;
          })}
        </div>
        <div className="tabs" role="group" aria-label="How sure the match is">
          {([...LEVELS, ["all", "All"]] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={level === k} className={level === k ? "on" : ""} onClick={() => { setLevel(k); setTopic("all"); leave(); }}>
              {label} ({narrowed.filter((r) => k === "all" || r.level === k).length})
            </button>
          ))}
        </div>
      </div>
      <div className="rate-row">
        <label className="field"><span>Show one topic at a time</span>
          <select className="input" value={topic} onChange={(e) => { setTopic(e.target.value); leave(); }}>
            <option value="all">All topics ({inLevel.length})</option>
            {byCount.map((t) => <option key={t.id} value={t.id}>{t.title} ({counts.get(t.id)})</option>)}
            {counts.has(0) && <option value="0">Unsorted ({counts.get(0)})</option>}
          </select>
        </label>
        <label className="field"><span>Search these links (title or address)</span><input className="input" type="search" value={find} placeholder="bible, youtube, arduino..." onChange={(e) => { setFind(e.target.value); leave(); }} /></label>
      </div>
      <Discover rows={rows} listed={listed} into={into} setRows={setRows} picked={group} onGroup={(g) => { setGroup(g); reset(); }} onError={onError} />
      <div className="rate-row bulk">
        <label className="check-line"><input type="checkbox" checked={listed.length > 0 && ticked === listed.length} onChange={(e) => tick(e.target.checked)} /> Tick all {listed.length} shown</label>
        <select className="input" aria-label="Move the ticked links shown to a topic" value="" disabled={!ticked} onChange={(e) => move(e.target.value)}>
          <option value="" disabled>Move {ticked} ticked to...</option>
          <option value="new">+ New research topic</option>
          <option value="0">Unsorted</option>
          {options}
        </select>
      </div>
      {listed.length === 0 && <p className="empty-note">Nothing here. Try another tab or clear the search.</p>}
      <ul className="found-links">
        {listed.slice(0, limit).map((r) => (
          <li key={r.url}>
            <input type="checkbox" aria-label={`Save ${r.title}`} checked={r.on} onChange={(e) => change(r.url, { on: e.target.checked })} />
            <div><a href={r.url} target="_blank" rel="noreferrer">{r.title}</a><small>{r.kinds.join(" + ")}{r.why && ` · ${r.why === "moved by you" ? r.why : `matched ${r.why}`}`} · {r.url}</small></div>
            <select className="input" aria-label={`Topic for ${r.title}`} value={r.topic_id ?? 0} onChange={(e) => change(r.url, filed(Number(e.target.value) || null))}>
              <option value={0}>Unsorted</option>
              {r.topic_id ? <option value={r.topic_id}>{topics.find((t) => t.id === r.topic_id)?.title}</option> : null}
              {options}
            </select>
          </li>
        ))}
      </ul>
      {listed.length > limit && <button type="button" className="btn-ghost" onClick={() => setLimit(limit + PAGE)}>Show more ({listed.length - limit} left)</button>}
    </>
  );
}
