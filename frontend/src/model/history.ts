import type { MindMap } from "./types";

/** One undoable action: the maps it changed, before and after (an edit in a sub-map changes its own file). */
export interface HistoryEntry {
  label: string;
  /** Consecutive edits with the same key (typing in one field) merge into one undo step. */
  coalesce?: string;
  changes: { folder: string; before: MindMap; after: MindMap }[];
}

export interface History {
  past: HistoryEntry[];
  future: HistoryEntry[];
}

export const HISTORY_LIMIT = 200;

export const emptyHistory = (): History => ({ past: [], future: [] });

export function record(h: History, entry: HistoryEntry): History {
  return { past: [...h.past, entry].slice(-HISTORY_LIMIT), future: [] };
}

/** Records `entry`, or merges it into the latest entry when both carry the same coalesce key. */
export function recordOrMerge(h: History, entry: HistoryEntry): History {
  const last = h.past[h.past.length - 1];
  if (!entry.coalesce || last?.coalesce !== entry.coalesce) return record(h, entry);
  const changes = [...last.changes];
  for (const c of entry.changes) {
    const i = changes.findIndex((x) => x.folder === c.folder);
    if (i >= 0) changes[i] = { ...changes[i], after: c.after };
    else changes.push(c);
  }
  return { past: [...h.past.slice(0, -1), { ...last, changes }], future: [] };
}

export function undo(h: History): { history: History; entry: HistoryEntry } | null {
  const entry = h.past[h.past.length - 1];
  if (!entry) return null;
  return { history: { past: h.past.slice(0, -1), future: [entry, ...h.future] }, entry };
}

export function redo(h: History): { history: History; entry: HistoryEntry } | null {
  const [entry, ...future] = h.future;
  if (!entry) return null;
  return { history: { past: [...h.past, entry], future }, entry };
}
