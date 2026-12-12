import type { MapNode, TopicNode } from "./types";
import { isPointer } from "./types";

export interface DiffEntry {
  id: string;
  label: string;
}

export interface MapDiff {
  added: DiffEntry[];
  changed: DiffEntry[];
  removed: DiffEntry[];
}

interface Flat {
  node: MapNode;
  parent: string | null;
}

function flatten(root: TopicNode): Map<string, Flat> {
  const out = new Map<string, Flat>();
  const visit = (node: MapNode, parent: string | null) => {
    out.set(node.id, { node, parent });
    if (!isPointer(node)) node.children.forEach((c) => visit(c, node.id));
  };
  visit(root, null);
  return out;
}

export function nodeLabel(node: MapNode): string {
  return isPointer(node) ? `🔗 ${node.subMap.folder}` : node.title || "(untitled)";
}

/** The node's own fields and parent, without its children. */
function signature({ node, parent }: Flat): string {
  if (isPointer(node)) return JSON.stringify([parent, node.subMap, node.colour]);
  return JSON.stringify([parent, node.title, node.note, node.colour, node.icon, node.tags, node.collapsed]);
}

/** Ids of the children both versions share, in order: a change means a reorder, not an insertion. */
function commonOrder(node: MapNode, other: Map<string, Flat>, parentId: string): string[] {
  if (isPointer(node)) return [];
  return node.children.map((c) => c.id).filter((id) => other.get(id)?.parent === parentId);
}

/** Added, changed and removed nodes, matched by id (D48). A reordered parent counts as changed. */
export function diffMaps(before: TopicNode, after: TopicNode): MapDiff {
  const a = flatten(before);
  const b = flatten(after);
  const diff: MapDiff = { added: [], changed: [], removed: [] };
  for (const [id, flat] of b) {
    const old = a.get(id);
    if (!old) diff.added.push({ id, label: nodeLabel(flat.node) });
    else if (
      signature(old) !== signature(flat) ||
      commonOrder(old.node, b, id).join() !== commonOrder(flat.node, a, id).join()
    )
      diff.changed.push({ id, label: nodeLabel(flat.node) });
  }
  for (const [id, flat] of a) if (!b.has(id)) diff.removed.push({ id, label: nodeLabel(flat.node) });
  return diff;
}

export function isEmptyDiff(d: MapDiff): boolean {
  return !d.added.length && !d.changed.length && !d.removed.length;
}
