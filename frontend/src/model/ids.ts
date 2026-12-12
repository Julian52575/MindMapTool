import type { MapNode } from "./types";
import { isPointer } from "./types";

export function collectIds(node: MapNode, into = new Set<string>()): Set<string> {
  into.add(node.id);
  if (!isPointer(node)) for (const c of node.children) collectIds(c, into);
  return into;
}

/** A short id not in `taken`; it is added to `taken`. */
export function newId(taken: Set<string>): string {
  for (;;) {
    const id = `n${Math.random().toString(36).slice(2, 10)}`;
    if (!taken.has(id)) {
      taken.add(id);
      return id;
    }
  }
}
