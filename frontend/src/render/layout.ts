import type { Colour, MapNode, MindMap, TopicNode } from "../model/types";
import { isPointer } from "../model/types";

export type Marker = "missing" | "elsewhere";

export interface LayoutNode {
  /** `${folder}/${id}`: unique because each map is rendered once (D39). */
  key: string;
  folder: string;
  id: string;
  parentKey: string | null;
  depth: number;
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  icon?: string;
  /** Effective colour, inherited from the parent unless set (D17). */
  colour?: Colour;
  hasNote: boolean;
  tags: string[];
  collapsed: boolean;
  /** Has children in the data, drawn or not: such nodes are ovals, leaves are rectangles. */
  hasChildren: boolean;
  /** Children in the data, drawn or not. */
  childCount: number;
  /** Generations below the node in the data (leaf = 0); each one makes it a step bigger. */
  level: number;
  fontSize: number;
  bold: boolean;
  /** Children not drawn because the node is collapsed or its sub-map is hidden. */
  hiddenCount: number;
  pointer?: { folder: string; visible: boolean; marker?: Marker };
}

export interface LayoutLink {
  from: string;
  to: string;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface Layout {
  nodes: LayoutNode[];
  links: LayoutLink[];
  byKey: Map<string, LayoutNode>;
  bounds: Bounds;
}

export interface LayoutOptions {
  /** Export: draw every collapsed node and hidden sub-map (D32). */
  expandAll?: boolean;
}

export const RING = 190;
const MIN_ARC = 52;
export const BASE_FONT = 14;
/** Each generation below a node scales it by this much, so grandparents stand out at a glance (D67). */
const GROWTH = 1.22;
/** Deep trees would otherwise give the root a giant node. */
export const MAX_LEVEL = 5;
const ROOT_BONUS = 1.15;
/** Extra scale by depth: most maps stop at depth 3, so the upper branches get more room (D83). */
const DEPTH_BOOST: Record<number, number> = { 1: 1.25, 2: 1.12 };
const MAX_CHARS = 28;

export const nodeKey = (folder: string, id: string) => `${folder}/${id}`;

export function displayTitle(title: string): string {
  const t = title.trim() || "…";
  return t.length > MAX_CHARS ? `${t.slice(0, MAX_CHARS - 1)}…` : t;
}

export function fontSizeFor(level: number, depth: number): number {
  // Capped after the boost so a deep branch never outgrows the main node.
  const scale = Math.min(GROWTH ** level * (DEPTH_BOOST[depth] ?? 1), GROWTH ** MAX_LEVEL);
  return Math.round(BASE_FONT * scale * (depth === 0 ? ROOT_BONUS : 1));
}

export function nodeSize(title: string, icon: string | undefined, fontSize: number, bold: boolean): { width: number; height: number } {
  const char = fontSize * (bold ? 0.6 : 0.53);
  return {
    width: Math.round(fontSize * 2 + displayTitle(title).length * char + (icon ? fontSize * 1.6 : 0)),
    height: Math.round(fontSize * 2.4),
  };
}

type Levels = Map<MapNode, number>;

/**
 * Subtree height in the data, memoised for one layout pass (a sub-map can
 * change while its pointer node stays the same object). Inside a sub-map, its
 * own sub-maps count as leaves so loops end.
 */
function levelOf(node: MapNode, getMap: (folder: string) => MindMap | null, memo: Levels, followPointers = true): number {
  const known = followPointers ? memo.get(node) : undefined;
  if (known !== undefined) return known;
  let level = 0;
  if (isPointer(node)) {
    const sub = followPointers ? getMap(node.subMap.folder) : null;
    level = sub ? levelOf(sub.root, getMap, memo, false) : 0;
  } else if (node.children.length) {
    level = 1 + Math.max(...node.children.map((c) => levelOf(c, getMap, memo, followPointers)));
  }
  if (followPointers) memo.set(node, level);
  return level;
}

interface VNode {
  node: Omit<LayoutNode, "x" | "y" | "depth" | "parentKey">;
  children: VNode[];
  leaves: number;
  angle: number;
}

function build(
  folder: string,
  node: MapNode,
  inherited: Colour | undefined,
  getMap: (folder: string) => MindMap | null,
  rendered: Set<string>,
  opts: LayoutOptions,
  memo: Levels,
  depth = 0,
): VNode {
  const level = levelOf(node, getMap, memo);
  const fontSize = fontSizeFor(level, depth);
  const style = { level, fontSize, bold: depth === 0 };
  if (isPointer(node)) {
    const { folder: sub, visible } = node.subMap;
    const subMap = getMap(sub);
    const base = { ...style, key: nodeKey(folder, node.id), folder, id: node.id, hasNote: false, tags: [] as string[], collapsed: false, hasChildren: false, childCount: 0 };
    if (!subMap) {
      const colour = node.colour ?? inherited;
      return leaf({ ...base, title: sub, colour, hiddenCount: 0, pointer: { folder: sub, visible, marker: "missing" } });
    }
    const root = subMap.root;
    const colour = node.colour ?? root.colour ?? inherited;
    const common = { ...base, title: root.title, icon: root.icon, colour, hasNote: root.note.trim() !== "", tags: root.tags, hasChildren: root.children.length > 0 };
    const open = (visible || opts.expandAll) && !(root.collapsed && !opts.expandAll);
    if (open && rendered.has(sub))
      return leaf({ ...common, hiddenCount: 0, pointer: { folder: sub, visible, marker: "elsewhere" } });
    if (!open) return leaf({ ...common, collapsed: root.collapsed, hiddenCount: root.children.length, pointer: { folder: sub, visible } });
    rendered.add(sub);
    const children = root.children.map((c) => build(sub, c, colour, getMap, rendered, opts, memo, depth + 1));
    return withChildren({ ...common, hiddenCount: 0, pointer: { folder: sub, visible } }, children);
  }
  const topic = node as TopicNode;
  const colour = topic.colour ?? inherited;
  const base = {
    ...style,
    key: nodeKey(folder, topic.id),
    folder,
    id: topic.id,
    title: topic.title,
    icon: topic.icon,
    colour,
    hasNote: topic.note.trim() !== "",
    tags: topic.tags,
    collapsed: topic.collapsed,
    hasChildren: topic.children.length > 0,
    childCount: topic.children.length,
  };
  if (topic.collapsed && !opts.expandAll) return leaf({ ...base, hiddenCount: topic.children.length });
  const children = topic.children.map((c) => build(folder, c, colour, getMap, rendered, opts, memo, depth + 1));
  return withChildren({ ...base, hiddenCount: 0 }, children);
}

function sized(n: Omit<VNode["node"], "width" | "height">): VNode["node"] {
  return { ...n, ...nodeSize(n.title, n.icon, n.fontSize, n.bold) };
}

function leaf(n: Omit<VNode["node"], "width" | "height">): VNode {
  return { node: sized(n), children: [], leaves: 1, angle: 0 };
}

function withChildren(n: Omit<VNode["node"], "width" | "height">, children: VNode[]): VNode {
  return { node: sized(n), children, leaves: Math.max(1, children.reduce((s, c) => s + c.leaves, 0)), angle: 0 };
}

/**
 * Splits each node's sector among its children by leaf count, clockwise (D26).
 * Below the main node, children may fan out only as far as the tangents from
 * their parent to the next ring, ±acos(r/r'), so a branch grows outward
 * instead of wrapping round behind the main node.
 */
function assignAngles(v: VNode, start: number, span: number, depth: number, radii: number[]) {
  v.angle = start + span / 2;
  if (!v.children.length) return;
  const cap = depth === 0 ? Math.PI * 2 : 2 * Math.acos(Math.min(1, radii[depth] / radii[depth + 1]));
  const fan = Math.min(span, cap);
  let at = depth === 0 ? start : v.angle - fan / 2;
  for (const c of v.children) {
    const share = (fan * c.leaves) / v.leaves;
    assignAngles(c, at, share, depth + 1, radii);
    at += share;
  }
}

/** Radial auto-layout (D7, D26): no stored coordinates. Each map is drawn once (D39, D41). */
export function layoutMap(folder: string, getMap: (folder: string) => MindMap | null, opts: LayoutOptions = {}): Layout | null {
  const map = getMap(folder);
  if (!map) return null;
  const rendered = new Set([folder]);
  const tree = build(folder, map.root, undefined, getMap, rendered, opts, new Map());

  const rings: VNode[][] = [];
  const collect = (v: VNode, d: number) => {
    (rings[d] ??= []).push(v);
    v.children.forEach((c) => collect(c, d + 1));
  };
  collect(tree, 0);

  // Rings clear the widest nodes on either side of them.
  const halfWidth = (d: number) => Math.max(...rings[d].map((v) => v.node.width / 2));
  const spacing = rings.map((_, d) => (d === 0 ? 0 : Math.max(RING, halfWidth(d - 1) + halfWidth(d) + 40)));
  const radii = spacing.map((_, d) => spacing.slice(0, d + 1).reduce((a, b) => a + b, 0));

  // The first child sits at 12 o'clock; the rest follow clockwise.
  const firstShare = tree.children.length ? (Math.PI * 2 * tree.children[0].leaves) / tree.leaves : 0;
  const lay = () => assignAngles(tree, -Math.PI / 2 - firstShare / 2, Math.PI * 2, 0, radii);
  // Angles and radii depend on each other: a crowded ring moves out, which
  // widens the fans that feed it. A few rounds settle it.
  for (let round = 0; round < 12; round++) {
    lay();
    let grown = false;
    for (let d = 1; d < rings.length; d++) {
      const minArc = Math.max(MIN_ARC, ...rings[d].map((v) => v.node.height + 14));
      const angles = rings[d].map((v) => v.angle).sort((a, b) => a - b);
      let gap = Infinity;
      for (let i = 0; i + 1 < angles.length; i++) gap = Math.min(gap, angles[i + 1] - angles[i]);
      if (angles.length > 1) gap = Math.min(gap, angles[0] + Math.PI * 2 - angles[angles.length - 1]);
      const needed = Math.max(radii[d - 1] + spacing[d], gap > 0 && gap !== Infinity ? minArc / gap : 0);
      if (needed > radii[d] + 0.5) {
        radii[d] = needed;
        grown = true;
      } else radii[d] = Math.max(radii[d], radii[d - 1] + spacing[d]);
    }
    if (!grown) break;
  }
  lay();

  const nodes: LayoutNode[] = [];
  const links: LayoutLink[] = [];
  const place = (v: VNode, depth: number, parentKey: string | null) => {
    const r = radii[depth];
    nodes.push({ ...v.node, depth, parentKey, x: r * Math.cos(v.angle), y: r * Math.sin(v.angle) });
    if (parentKey) links.push({ from: parentKey, to: v.node.key });
    v.children.forEach((c) => place(c, depth + 1, v.node.key));
  };
  place(tree, 0, null);

  const bounds = nodes.reduce<Bounds>(
    (b, n) => ({
      minX: Math.min(b.minX, n.x - n.width / 2),
      minY: Math.min(b.minY, n.y - n.height / 2),
      maxX: Math.max(b.maxX, n.x + n.width / 2),
      maxY: Math.max(b.maxY, n.y + n.height / 2),
    }),
    { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
  );
  return { nodes, links, byKey: new Map(nodes.map((n) => [n.key, n])), bounds };
}
