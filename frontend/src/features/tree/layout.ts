import type { Topic } from "./types";

export const NODE_W = 220;
export const NODE_H = 84;
const COL = 270;
const ROW = 104;

export type Placed = { id: number; x: number; y: number };

/** Left-to-right tidy layout: children sit in the next column, parents centre on their children. */
export function layoutTree(topics: Topic[]) {
  const byId = new Map(topics.map((t) => [t.id, t]));
  const depth = new Map<number, number>();
  const depthOf = (id: number): number => {
    if (!depth.has(id)) {
      depth.set(id, 0); // links are cycle-free; this only guards against bad data
      const parents = byId.get(id)!.parent_ids.filter((p) => byId.has(p));
      depth.set(id, parents.length ? 1 + Math.max(...parents.map(depthOf)) : 0);
    }
    return depth.get(id)!;
  };

  const y = new Map<number, number>();
  let row = 0;
  const place = (id: number): number => {
    if (y.has(id)) return y.get(id)!;
    y.set(id, row * ROW);
    const children = byId.get(id)!.children_ids.filter((c) => byId.has(c) && !y.has(c));
    if (!children.length) return row++ * ROW;
    const ys = children.map(place);
    const middle = (ys[0] + ys[ys.length - 1]) / 2;
    y.set(id, middle);
    return middle;
  };
  topics.filter((t) => !t.parent_ids.some((p) => byId.has(p))).forEach((t) => place(t.id));
  topics.forEach((t) => place(t.id));

  const nodes: Placed[] = topics.map((t) => ({ id: t.id, x: 24 + depthOf(t.id) * COL, y: 24 + y.get(t.id)! }));
  // children that are folded away simply have no line
  const edges = topics.flatMap((t) => t.children_ids.filter((c) => byId.has(c)).map((c) => ({ from: t.id, to: c })));
  return {
    nodes,
    edges,
    width: Math.max(0, ...nodes.map((n) => n.x + NODE_W)) + 24,
    height: Math.max(0, ...nodes.map((n) => n.y + NODE_H)) + 24,
  };
}
