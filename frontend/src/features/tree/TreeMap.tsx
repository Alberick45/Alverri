import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { layoutTree, NODE_H, NODE_W } from "./layout";
import { STAGES, type Topic } from "./types";

const clamp = (z: number) => Math.min(1.8, Math.max(0.35, z));

const FOLD_ABOVE = 15;

/** A topic shows when it is a root, or one of its parents is showing and open. */
function unfolded(topics: Topic[], open: Set<number>) {
  const byId = new Map(topics.map((t) => [t.id, t]));
  const seen = new Set<number>();
  const show = (id: number) => {
    if (seen.has(id)) return;
    seen.add(id);
    if (open.has(id)) byId.get(id)!.children_ids.filter((c) => byId.has(c)).forEach(show);
  };
  topics.filter((t) => !t.parent_ids.some((p) => byId.has(p))).forEach((t) => show(t.id));
  return topics.filter((t) => seen.has(t.id));
}

export function TreeMap({ topics, searching, startOpen, selectedId, onSelect, onAdd }: { topics: Topic[]; searching: boolean; startOpen: boolean; selectedId: number | null; onSelect: (id: number) => void; onAdd: () => void }) {
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [all, setAll] = useState(startOpen); // one course shows everything; the whole tree starts folded
  const folds = !all && !searching && topics.length > FOLD_ABOVE;
  const shown = useMemo(() => (folds ? unfolded(topics, open) : topics), [topics, folds, open]);
  const layout = useMemo(() => layoutTree(shown), [shown]);
  const byId = useMemo(() => new Map(topics.map((t) => [t.id, t])), [topics]);
  const toggle = (id: number) => setOpen((o) => { const next = new Set(o); next.has(id) ? next.delete(id) : next.add(id); return next; });
  const at = useMemo(() => new Map(layout.nodes.map((n) => [n.id, n])), [layout]);
  const viewport = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, zoom: 1 });
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  function fit() {
    const box = viewport.current?.getBoundingClientRect();
    if (!box) return;
    const zoom = clamp(Math.max(0.7, Math.min(1, box.width / layout.width, (box.height - 60) / layout.height)));
    setView({ x: 0, y: 0, zoom });
  }
  useEffect(() => { fit(); }, [layout.width, layout.height]);

  const zoomBy = (d: number) => setView((v) => ({ ...v, zoom: clamp(v.zoom + d) }));
  const panBy = (dx: number, dy: number) => setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));

  function onKeyDown(e: React.KeyboardEvent) {
    const moves: Record<string, () => void> = {
      "+": () => zoomBy(0.1), "=": () => zoomBy(0.1), "-": () => zoomBy(-0.1),
      ArrowLeft: () => panBy(30, 0), ArrowRight: () => panBy(-30, 0), ArrowUp: () => panBy(0, 30), ArrowDown: () => panBy(0, -30),
    };
    if (moves[e.key]) { moves[e.key](); e.preventDefault(); }
  }

  return (
    <section className="map-canvas-wrap" aria-label="Topic map">
      <div
        className="map-canvas" ref={viewport} tabIndex={0}
        aria-label="Knowledge map. Arrow keys pan, plus and minus zoom, tab reaches topics."
        onKeyDown={onKeyDown}
        onWheel={(e) => { if (e.ctrlKey || e.metaKey) zoomBy(e.deltaY < 0 ? 0.08 : -0.08); else panBy(-e.deltaX, -e.deltaY); }}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          drag.current = { x: e.clientX, y: e.clientY, px: view.x, py: view.y };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => { const d = drag.current; if (d) setView((v) => ({ ...v, x: d.px + e.clientX - d.x, y: d.py + e.clientY - d.y })); }}
        onPointerUp={() => { drag.current = null; }}
      >
        <div className="map-inner" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}>
          <svg className="map-lines" width={layout.width} height={layout.height} aria-hidden="true">
            {layout.edges.map((e) => {
              const a = at.get(e.from)!, b = at.get(e.to)!;
              const x1 = a.x + NODE_W, y1 = a.y + NODE_H / 2, x2 = b.x, y2 = b.y + NODE_H / 2, mx = (x1 + x2) / 2;
              return <path key={`${e.from}-${e.to}`} d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`} fill="none" stroke="#9aa2e0" strokeWidth="2" />;
            })}
          </svg>
          {layout.nodes.map((n) => {
            const t = byId.get(n.id)!;
            const stage = STAGES[t.stage];
            const foldable = folds && t.children_ids.some((c) => byId.has(c));
            return (
              <Fragment key={n.id}>
              <button type="button" title={t.title} aria-pressed={selectedId === n.id}
                className={`map-node ${selectedId === n.id ? "selected" : ""}`}
                style={{ left: n.x, top: n.y, width: NODE_W, height: NODE_H }}
                onClick={() => onSelect(n.id)}
              >
                <span className="map-node-dot" style={{ background: stage.color }} aria-hidden="true" />
                <span className="map-node-body">
                  <span className="map-node-title">{t.title}</span>
                  <span className="map-node-sub">{stage.label}{t.children_ids.length ? ` · ${t.children_ids.length} sub` : ""}</span>
                </span>
              </button>
              {foldable && (
                <button type="button" className="map-fold" style={{ left: n.x + NODE_W - 14, top: n.y + NODE_H / 2 - 14 }}
                  aria-expanded={open.has(n.id)} aria-label={`${open.has(n.id) ? "Hide" : "Show"} subtopics of ${t.title}`} onClick={() => toggle(n.id)}>
                  {open.has(n.id) ? "−" : "+"}
                </button>
              )}
              </Fragment>
            );
          })}
          {!topics.length && <button type="button" className="map-node map-node-empty" style={{ left: 24, top: 24, width: NODE_W }} onClick={onAdd}>+ Add topic</button>}
        </div>
        <div className="map-legend" aria-label="Status legend">
          {Object.values(STAGES).map((s) => <span key={s.label}><i style={{ background: s.color }} />{s.label}</span>)}
        </div>
        <div className="map-zoom">
          {!searching && topics.length > FOLD_ABOVE && <button type="button" className="btn-ghost" onClick={() => { setAll(!all); setOpen(new Set()); }}>{all ? "Fold" : "Open all"}</button>}
          <button type="button" className="btn-ghost" onClick={() => zoomBy(0.1)} aria-label="Zoom in">+</button>
          <button type="button" className="btn-ghost" onClick={() => zoomBy(-0.1)} aria-label="Zoom out">−</button>
          <button type="button" className="btn-ghost" onClick={fit}>Fit</button>
        </div>
      </div>
    </section>
  );
}
