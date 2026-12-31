import { useRef, useState } from "react";
import { post } from "../../components/api";
import type { Row } from "./LinkReview";

export type Group = { name: string; urls: string[] };
type Props = { rows: Row[]; listed: Row[]; into: string; setRows: (change: (all: Row[]) => Row[]) => void; onGroup: (g: Group | null) => void; picked: Group | null; onError: (text: string) => void };
type ReadBack = { links: (Omit<Row, "on"> & { about: string })[]; unread: number };
const BATCH = 16;
const slim = (r: Row) => ({ url: r.url, title: r.title.slice(0, 300), kinds: r.kinds, about: (r.about || "").slice(0, 600) });

/** Visit the chosen pages to match them better, and offer new topics for what is still unfiled. */
export function Discover({ rows, listed, into, setRows, onGroup, picked, onError }: Props) {
  const [progress, setProgress] = useState("");
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [busy, setBusy] = useState(false);
  const stop = useRef(false);
  const chosen = listed.some((r) => r.on) ? listed.filter((r) => r.on) : listed;
  const unfiled = rows.filter((r) => r.level !== "sure");

  async function read() {
    if (!window.confirm(`Visit ${chosen.length} pages from this computer? Each site sees one ordinary visit, with no sign-in. This needs internet.`)) return;
    stop.current = false; setBusy(true);
    let done = 0, unread = 0;
    try {
      for (let at = 0; at < chosen.length && !stop.current; at += BATCH) {
        const part = chosen.slice(at, at + BATCH);
        const back = await post<ReadBack>("/api/browser/read", { items: part.map(slim), into });
        done += part.length; unread += back.unread;
        const found = new Map(back.links.map((l) => [l.url, l]));
        setRows((all) => all.map((r) => {
          const l = found.get(r.url);
          if (!l) return r;
          // your own choice wins; and a page that matches nothing keeps what was already suggested
          if (r.why === "moved by you" || l.level === "none") return { ...r, title: l.title, about: l.about };
          return { ...r, title: l.title, about: l.about, topic_id: l.topic_id, level: l.level, why: l.why };
        }));
        setProgress(`Read ${done} of ${chosen.length}${unread ? `, ${unread} could not be read` : ""}.`);
      }
    } catch (e) { onError((e as Error).message); }
    setBusy(false);
  }
  async function suggest() {
    setBusy(true);
    try { setGroups((await post<{ groups: Group[] }>("/api/browser/suggest", { items: unfiled.map(slim) })).groups); onGroup(null); }
    catch (e) { onError((e as Error).message); }
    setBusy(false);
  }
  const present = new Set(rows.filter((r) => r.level !== "sure").map((r) => r.url));

  return (
    <div className="discover">
      <div className="rate-row">
        <button type="button" className="btn-secondary" onClick={read} disabled={busy || !chosen.length}>Read {chosen.length} pages</button>
        {busy && <button type="button" className="btn-ghost" onClick={() => { stop.current = true; }}>Stop</button>}
        <button type="button" className="btn-secondary" onClick={suggest} disabled={busy || !unfiled.length}>Suggest new topics</button>
        <span className="panel-sub" role="status">{progress || "Reads the ticked links, or everything shown if none are ticked."}</span>
      </div>
      {groups && (
        <div className="suggestions">
          <p className="panel-sub">{groups.length ? "Possible new topics. Open one, untick what does not belong, then Move ticked to → New research topic." : "No large enough group among the unfiled links."}</p>
          <div className="chips">
            {groups.map((g) => {
              const left = g.urls.filter((u) => present.has(u)).length;
              return left > 0 && <button key={g.name} type="button" className={`chip${picked?.name === g.name ? " on" : ""}`} aria-pressed={picked?.name === g.name} onClick={() => onGroup(picked?.name === g.name ? null : g)}>{g.name} ({left})</button>;
            })}
          </div>
        </div>
      )}
    </div>
  );
}
