import type { Layout, LayoutNode } from "./layout";
import { BASE_FONT, displayTitle, MAX_LEVEL } from "./layout";
import { MAX_CHILDREN } from "../model/types";
import type { ResolvedTheme } from "./palette";
import { neutral, shade } from "./palette";

export interface NodeShape {
  node: LayoutNode;
  x: number;
  y: number;
  width: number;
  height: number;
  rx: number;
  fill: string;
  stroke: string;
  strokeWidth: number;
  dashed: boolean;
  text: string;
  textColour: string;
  fontSize: number;
  bold: boolean;
  /** After the title: ⚠️ missing sub-map, ↗ shown elsewhere. */
  badge: string;
  /** Top-right corner: the number of children folded away, as keycap emoji. */
  count: string;
}

export interface LinkShape {
  from: string;
  to: string;
  d: string;
  stroke: string;
}

export const MARKER_TEXT = { missing: "⚠️", elsewhere: "↗" } as const;

export function badgeFor(n: LayoutNode): string {
  return n.pointer?.marker ? MARKER_TEXT[n.pointer.marker] : "";
}

/** 3 → 3️⃣, 10 → 🔟, 12 → 1️⃣2️⃣. */
export function countEmoji(n: number): string {
  if (n <= 0) return "";
  if (n === 10) return "🔟";
  return [...String(n)].map((d) => `${d}\uFE0F\u20E3`).join("");
}

export function nodeShape(n: LayoutNode, theme: ResolvedTheme): NodeShape {
  const s = shade(theme, n.colour);
  const badge = badgeFor(n);
  const width = n.width + (badge ? n.fontSize * 1.4 : 0);
  return {
    node: n,
    x: n.x - width / 2,
    y: n.y - n.height / 2,
    width,
    height: n.height,
    // Nodes with children are ovals, leaves rectangles.
    rx: n.hasChildren ? n.height / 2 : 5,
    fill: s.fill,
    stroke: s.stroke,
    strokeWidth: 1.5 + 0.5 * Math.min(n.level, MAX_LEVEL) + (n.depth === 0 ? 1 : 0),
    // A sub-map pointer is drawn dashed so it reads as a link to another file.
    dashed: Boolean(n.pointer),
    text: `${n.icon ? `${n.icon} ` : ""}${displayTitle(n.title)}`,
    textColour: neutral(theme).text,
    fontSize: n.fontSize,
    bold: n.bold,
    badge,
    count: countEmoji(n.hiddenCount),
  };
}

export function linkShape(layout: Layout, from: string, to: string, theme: ResolvedTheme): LinkShape {
  const a = layout.byKey.get(from) as LayoutNode;
  const b = layout.byKey.get(to) as LayoutNode;
  // A gentle curve: the control point sits at the child's radius on the parent's bearing.
  const ra = Math.hypot(a.x, a.y);
  const rb = Math.hypot(b.x, b.y);
  const cx = ra > 0 ? (a.x / ra) * ((ra + rb) / 2) : (b.x * 0.5);
  const cy = ra > 0 ? (a.y / ra) * ((ra + rb) / 2) : (b.y * 0.5);
  const r = (v: number) => Math.round(v * 10) / 10;
  return {
    from,
    to,
    d: `M${r(a.x)},${r(a.y)} Q${r(cx)},${r(cy)} ${r(b.x)},${r(b.y)}`,
    stroke: b.colour ? shade(theme, b.colour).stroke : neutral(theme).link,
  };
}

export function shapes(layout: Layout, theme: ResolvedTheme): { nodes: NodeShape[]; links: LinkShape[] } {
  return {
    links: layout.links.map((l) => linkShape(layout, l.from, l.to, theme)),
    nodes: layout.nodes.map((n) => nodeShape(n, theme)),
  };
}

const TAU = Math.PI * 2;
const cw = (a: number) => ((a % TAU) + TAU) % TAU;

function linkAngles(layout: Layout, n: LayoutNode): number[] {
  const out: number[] = [];
  for (const l of layout.links) {
    const other = l.from === n.key ? l.to : l.to === n.key ? l.from : null;
    const o = other ? layout.byKey.get(other) : undefined;
    if (o) out.push(Math.atan2(o.y - n.y, o.x - n.x));
  }
  return out;
}

/**
 * Where a node's single "+" bubble points (D69): up for a lone main node,
 * away from the only link, otherwise the middle of the widest gap between
 * links. Null on sub-map nodes, which cannot have children, and on full nodes (D77).
 */
export function plusAngle(layout: Layout, key: string): number | null {
  const n = layout.byKey.get(key);
  if (!n || n.pointer || n.childCount >= MAX_CHILDREN) return null;
  const angles = linkAngles(layout, n).map(cw).sort((a, b) => a - b);
  if (!angles.length) return -Math.PI / 2;
  if (angles.length === 1) return angles[0] + Math.PI;
  let best = { gap: -1, mid: 0 };
  angles.forEach((a, i) => {
    const next = i + 1 < angles.length ? angles[i + 1] : angles[0] + TAU;
    if (next - a > best.gap) best = { gap: next - a, mid: a + (next - a) / 2 };
  });
  return best.mid;
}

/** The bubble grows with its node: 11 px beside the default 14 px text. */
export function plusRadius(s: NodeShape): number {
  return (s.fontSize * 11) / BASE_FONT;
}

/** Where the bubble sits: just off the node's box, along its angle. */
export function plusPosition(s: NodeShape, angle: number): { x: number; y: number } {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const toEdge = Math.min(Math.abs(cos) > 1e-9 ? s.width / 2 / Math.abs(cos) : Infinity, Math.abs(sin) > 1e-9 ? s.height / 2 / Math.abs(sin) : Infinity);
  const d = toEdge + plusRadius(s) * 1.2;
  return { x: s.x + s.width / 2 + cos * d, y: s.y + s.height / 2 + sin * d };
}

/**
 * Where a child added from the bubble goes among the drawn children, which run
 * clockwise: counted clockwise from the parent link, or for the main node from
 * the gap between its last and first child. Folded nodes append.
 */
export function insertionIndex(layout: Layout, key: string, angle: number): number {
  const n = layout.byKey.get(key);
  if (!n) return 0;
  const bearing = (o: LayoutNode) => Math.atan2(o.y - n.y, o.x - n.x);
  const children = layout.nodes.filter((c) => c.parentKey === key);
  if (!children.length) return n.childCount;
  const parent = n.parentKey ? layout.byKey.get(n.parentKey) : undefined;
  let ref: number;
  if (parent) ref = bearing(parent);
  else {
    const first = bearing(children[0]);
    const last = bearing(children[children.length - 1]);
    ref = children.length === 1 ? first + Math.PI : last + cw(first - last) / 2;
  }
  // An angle right on the reference lies in the gap after the last child, not before the first.
  const target = cw(angle - ref) || TAU;
  return children.filter((c) => cw(bearing(c) - ref) < target).length;
}
