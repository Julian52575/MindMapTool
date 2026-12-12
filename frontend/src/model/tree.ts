import { collectIds, newId } from "./ids";
import type { MapNode, PointerNode, TopicNode } from "./types";
import { isPointer, MAX_CHILDREN } from "./types";

export type TopicPatch = Partial<Pick<TopicNode, "title" | "note" | "colour" | "icon" | "tags" | "collapsed">>;

export function findNode(root: MapNode, id: string): MapNode | null {
  if (root.id === id) return root;
  if (isPointer(root)) return null;
  for (const c of root.children) {
    const hit = findNode(c, id);
    if (hit) return hit;
  }
  return null;
}

/** The ancestors of `id`, root first, excluding the node itself; null when absent. */
export function pathTo(root: TopicNode, id: string): TopicNode[] | null {
  if (root.id === id) return [];
  for (const c of root.children) {
    if (c.id === id) return [root];
    if (!isPointer(c)) {
      const sub = pathTo(c, id);
      if (sub) return [root, ...sub];
    }
  }
  return null;
}

export function findParent(root: TopicNode, id: string): TopicNode | null {
  const path = pathTo(root, id);
  return path && path.length ? path[path.length - 1] : null;
}

/** Copies only the nodes on the path to `id`; `fn` returns the replacement (or null to remove it). */
function mapAt(root: TopicNode, id: string, fn: (n: MapNode) => MapNode | null): TopicNode {
  const visit = (node: TopicNode): TopicNode => {
    let changed = false;
    const children: MapNode[] = [];
    for (const c of node.children) {
      if (c.id === id) {
        const next = fn(c);
        changed = true;
        if (next) children.push(next);
      } else if (!isPointer(c)) {
        const next = visit(c);
        if (next !== c) changed = true;
        children.push(next);
      } else children.push(c);
    }
    return changed ? { ...node, children } : node;
  };
  if (root.id === id) {
    const next = fn(root);
    if (!next || isPointer(next)) throw new Error("the root must stay a topic node");
    return next;
  }
  return visit(root);
}

export function updateTopic(root: TopicNode, id: string, patch: TopicPatch): TopicNode {
  return mapAt(root, id, (n) => {
    if (isPointer(n)) return n;
    const next: TopicNode = { ...n, ...patch };
    for (const k of ["colour", "icon"] as const) if (next[k] === undefined || next[k] === "") delete next[k];
    return next;
  });
}

export function updatePointer(root: TopicNode, id: string, patch: Partial<PointerNode["subMap"]> & { colour?: PointerNode["colour"] | null }): TopicNode {
  return mapAt(root, id, (n) => {
    if (!isPointer(n)) return n;
    const { colour, ...sub } = patch;
    const next: PointerNode = { ...n, subMap: { ...n.subMap, ...sub } };
    if (colour === null) delete next.colour;
    else if (colour) next.colour = colour;
    return next;
  });
}

export function emptyTopic(id: string, title = ""): TopicNode {
  return { id, title, note: "", tags: [], collapsed: false, children: [] };
}

/** Inserts `child` under `parentId` at `index` (end by default); returns the new root. */
export function insertChild(root: TopicNode, parentId: string, child: MapNode, index?: number): TopicNode {
  return mapAt(root, parentId, (n) => {
    if (isPointer(n)) throw new Error("a sub-map node has no children of its own");
    const children = [...n.children];
    children.splice(index ?? children.length, 0, child);
    return { ...n, children, collapsed: false };
  });
}

/** Whether a node can take one more child: a topic with fewer than MAX_CHILDREN. */
export function hasRoom(root: TopicNode, parentId: string): boolean {
  const n = findNode(root, parentId);
  return Boolean(n && !isPointer(n) && n.children.length < MAX_CHILDREN);
}

export function addChild(root: TopicNode, parentId: string, title = ""): { root: TopicNode; id: string } | null {
  if (!hasRoom(root, parentId)) return null;
  const id = newId(collectIds(root));
  return { root: insertChild(root, parentId, emptyTopic(id, title)), id };
}

export function addSibling(root: TopicNode, id: string, title = ""): { root: TopicNode; id: string } | null {
  const parent = findParent(root, id);
  if (!parent || parent.children.length >= MAX_CHILDREN) return null;
  const newIdValue = newId(collectIds(root));
  const index = parent.children.findIndex((c) => c.id === id) + 1;
  return { root: insertChild(root, parent.id, emptyTopic(newIdValue, title), index), id: newIdValue };
}

export function removeNode(root: TopicNode, id: string): TopicNode {
  if (root.id === id) throw new Error("the root cannot be removed");
  return mapAt(root, id, () => null);
}

/** Drag-to-reparent (D28): refused when it would put a node under itself. */
export function moveNode(root: TopicNode, id: string, newParentId: string, index?: number): TopicNode | null {
  if (id === root.id || id === newParentId) return null;
  const node = findNode(root, id);
  const target = findNode(root, newParentId);
  if (!node || !target || isPointer(target)) return null;
  if (findNode(node, newParentId)) return null;
  if (findParent(root, id)?.id !== newParentId && target.children.length >= MAX_CHILDREN) return null;
  return insertChild(removeNode(root, id), newParentId, node, index);
}

/** Moves a node one place earlier or later among its siblings (clockwise order). */
export function reorder(root: TopicNode, id: string, delta: -1 | 1): TopicNode | null {
  const parent = findParent(root, id);
  if (!parent) return null;
  const i = parent.children.findIndex((c) => c.id === id);
  const j = i + delta;
  if (j < 0 || j >= parent.children.length) return null;
  const node = parent.children[i];
  return insertChild(removeNode(root, id), parent.id, node, j);
}

export function pointers(root: MapNode): PointerNode[] {
  if (isPointer(root)) return [root];
  return root.children.flatMap(pointers);
}

export function isEmptyMap(root: TopicNode): boolean {
  return root.children.length === 0 && root.note.trim() === "";
}

export type WalkOrder = "in" | "pre" | "post";

/**
 * Topic nodes in walk order (D8). Sub-map nodes are skipped; their parent is
 * still visited (D33). In-order for an n-ary tree: the first child's subtree,
 * then the node, then the remaining children.
 */
export function walk(root: TopicNode, order: WalkOrder): TopicNode[] {
  const out: TopicNode[] = [];
  const visit = (n: TopicNode) => {
    const kids = n.children.filter((c): c is TopicNode => !isPointer(c));
    if (order === "pre") out.push(n);
    if (order === "in") {
      if (kids.length) visit(kids[0]);
      out.push(n);
      kids.slice(1).forEach(visit);
      return;
    }
    kids.forEach(visit);
    if (order === "post") out.push(n);
  };
  visit(root);
  return out;
}

/** Nodes below a topic in its own file; a sub-map's nodes live in another file and are not counted. */
export function countDescendants(node: MapNode): number {
  return isPointer(node) ? 0 : node.children.reduce((sum, c) => sum + 1 + countDescendants(c), 0);
}

/** Deleting such a node takes more than its direct children with it, so it is confirmed first (D79). */
export function hasGrandchildren(node: MapNode): boolean {
  return !isPointer(node) && node.children.some((c) => !isPointer(c) && c.children.length > 0);
}
