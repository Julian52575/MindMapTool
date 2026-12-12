import { pointers } from "./tree";
import type { MindMap } from "./types";

/**
 * Whether linking `target` as a sub-map inside `host` would close a loop (D22):
 * true when `target` is `host` or reaches `host` through its own sub-maps.
 * Unknown maps (`lookup` returns null) are treated as leaves.
 */
export function wouldCycle(host: string, target: string, lookup: (folder: string) => MindMap | null): boolean {
  const seen = new Set<string>();
  const stack = [target];
  while (stack.length) {
    const folder = stack.pop() as string;
    if (folder === host) return true;
    if (seen.has(folder)) continue;
    seen.add(folder);
    const map = lookup(folder);
    if (map) for (const p of pointers(map.root)) stack.push(p.subMap.folder);
  }
  return false;
}
