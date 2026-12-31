import { useEffect, useRef, useState } from "react";
import { useHighlight } from "./highlight";
import { Reader } from "./Reader";
import type { PartProps } from "./types";

type Props = PartProps & { words: string[]; source: number; finding: number; onClear: () => void };

/** What you searched for, gathered at the top of the topic with your pick first. */
export function Matches({ board, words, source, finding, onClear, onChange, onError }: Props) {
  const box = useRef<HTMLElement>(null);
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => { setOpen(finding || null); }, [finding, board.topic_id]);
  useHighlight(box, words, `${board.topic_id} ${source} ${finding} ${open}`);

  const score = (text: string) => words.filter((w) => new RegExp(`(^|[^a-z])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(text)).length;
  // keep only the closest matches, and always the one that was picked
  const sourceText = (s: (typeof board.sources)[number]) => `${s.title} ${s.url} ${s.preview?.title || ""}`;
  const top = Math.max(1, ...board.sources.map((s) => score(sourceText(s))), ...board.findings.map((f) => score(f.shown)));
  function best<T extends { id: number }>(items: T[], textOf: (t: T) => string, picked: number) {
    return items.map((item) => ({ item, n: score(textOf(item)) + (item.id === picked ? 100 : 0) }))
      .filter((s) => s.n >= top).sort((a, b) => b.n - a.n).map((s) => s.item);
  }
  const sources = best(board.sources, sourceText, source);
  const findings = best(board.findings, (f) => f.shown, finding);
  const at = findings.findIndex((f) => f.id === open);

  return (
    <section className="panel matches" ref={box} aria-label="Your search results">
      <div className="panel-header">
        <h3 className="panel-title">Matches for “{words.join(" ")}”</h3>
        <button type="button" className="btn-ghost" onClick={onClear}>Clear</button>
      </div>
      {!sources.length && !findings.length && <p className="empty-note">Nothing on this topic matches any more.</p>}
      {sources.map((s) => (
        <div key={s.id} className={`match${s.id === source ? " picked" : ""}`}>
          <div><strong>{s.preview?.title || s.title}</strong><small>{s.url}</small></div>
          {/^https?:\/\//i.test(s.url) && <a className="btn-primary" href={s.url} target="_blank" rel="noreferrer">Open</a>}
        </div>
      ))}
      {findings.map((f) => (
        <button key={f.id} type="button" className={`match${f.id === finding ? " picked" : ""}`} onClick={() => setOpen(f.id)}>
          <div><strong>{f.title}</strong><small>{around(f.shown, words)}</small></div>
          <span>Read</span>
        </button>
      ))}
      {at >= 0 && (
        <Reader board={board} findings={findings} at={at} words={words} onMove={(i) => setOpen(findings[i].id)} onClose={() => setOpen(null)} onChange={onChange} onError={onError} />
      )}
    </section>
  );
}

function around(text: string, words: string[]) {
  const flat = text.replace(/[#*`>|]+/g, " ").replace(/\s+/g, " ");
  const low = flat.toLowerCase();
  const found = words.map((w) => low.indexOf(w)).filter((i) => i >= 0);
  const start = Math.max(0, (found.length ? Math.min(...found) : 0) - 60);
  return `${start ? "… " : ""}${flat.slice(start, start + 200)}`;
}
