import type { Layout, LayoutNode } from "./layout";
import { plusAngle } from "./shapes";

export type Direction = "left" | "right" | "up" | "down";

export type Selection =
  | { kind: "node"; key: string }
  | { kind: "link"; from: string; to: string; dir: Direction }
  /** A node's "+" bubble (D69). */
  | { kind: "plus"; key: string };

const ARROW_ANGLE: Record<Direction, number> = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
const VECTORS: Record<Direction, [number, number]> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
/** A link counts as lying in a direction within about 70° of it. */
const MIN_COS = 0.34;

export function directionOfKey(key: string): Direction | null {
  return ({ ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" } as const)[key as "ArrowLeft"] ?? null;
}

/** Nodes linked to `key`: its parent and its children. */
export function neighbours(layout: Layout, key: string): LayoutNode[] {
  const out: LayoutNode[] = [];
  for (const l of layout.links) {
    if (l.from === key) out.push(layout.byKey.get(l.to) as LayoutNode);
    else if (l.to === key) out.push(layout.byKey.get(l.from) as LayoutNode);
  }
  return out;
}

function cosine(from: LayoutNode, to: LayoutNode, dir: Direction): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const [vx, vy] = VECTORS[dir];
  return (dx * vx + dy * vy) / len;
}

function linkInDirection(layout: Layout, fromKey: string, dir: Direction, atLeast = MIN_COS): Selection | null {
  const from = layout.byKey.get(fromKey);
  if (!from) return null;
  let best: LayoutNode | null = null;
  let bestCos = atLeast;
  for (const n of neighbours(layout, fromKey)) {
    const c = cosine(from, n, dir);
    if (c > bestCos) {
      best = n;
      bestCos = c;
    }
  }
  return best ? { kind: "link", from: fromKey, to: best.key, dir } : null;
}

/**
 * Arrow-key navigation along links (D28): from a node an arrow selects the
 * link in that direction, or the node's "+" bubble when it lies closer to
 * the arrow than any link and within 90° of it; the same arrow again moves to the node a link
 * points to; up/down on a left/right link switches to the link above or
 * below. From the bubble an arrow pointing back returns to the node, others
 * follow a link from the node.
 */
export function navigate(layout: Layout, sel: Selection, dir: Direction): Selection {
  if (sel.kind === "node") {
    // Whichever lies closer to the arrow wins: a link, or the "+" bubble.
    const angle = plusAngle(layout, sel.key);
    const bubble = angle === null ? -1 : Math.cos(angle - ARROW_ANGLE[dir]);
    const link = linkInDirection(layout, sel.key, dir, Math.max(MIN_COS, bubble));
    if (link) return link;
    return bubble > 0 ? { kind: "plus", key: sel.key } : sel;
  }
  if (sel.kind === "plus") {
    const node: Selection = { kind: "node", key: sel.key };
    const angle = plusAngle(layout, sel.key);
    // Pointing back returns to the node; other arrows follow a link from it.
    if (angle === null || Math.cos(angle - ARROW_ANGLE[dir]) < -MIN_COS) return node;
    return linkInDirection(layout, sel.key, dir) ?? sel;
  }
  if (dir === sel.dir) return { kind: "node", key: sel.to };
  const from = layout.byKey.get(sel.from);
  if (from && (dir === "up" || dir === "down") && (sel.dir === "left" || sel.dir === "right")) {
    const current = layout.byKey.get(sel.to) as LayoutNode;
    const sameSide = neighbours(layout, sel.from).filter((n) => n.key !== sel.to && cosine(from, n, sel.dir) > 0);
    const candidates = sameSide.filter((n) => (dir === "up" ? n.y < current.y : n.y > current.y));
    candidates.sort((a, b) => Math.abs(a.y - current.y) - Math.abs(b.y - current.y));
    return candidates.length ? { ...sel, to: candidates[0].key } : sel;
  }
  return linkInDirection(layout, sel.from, dir) ?? sel;
}

/** The node a selection belongs to: the node itself, a bubble's node, or a link's origin. */
export function anchorKey(sel: Selection): string {
  return sel.kind === "link" ? sel.from : sel.key;
}
