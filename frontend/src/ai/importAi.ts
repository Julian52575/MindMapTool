import type { MapDiff } from "../model/diff";
import { diffMaps } from "../model/diff";
import { collectIds, newId } from "../model/ids";
import { parseMap } from "../model/schema";
import { findNode, pointers } from "../model/tree";
import type { MapNode, MindMap } from "../model/types";
import { isPointer } from "../model/types";

export type AiImport = { ok: true; map: MindMap; diff: MapDiff } | { ok: false; feedback: string };

/** The JSON inside an AI reply: a ```json block, else the outermost braces. */
export function extractJson(text: string): string {
  const fenced = /```(?:json)?\s*\n([\s\S]*?)\n```/.exec(text);
  if (fenced) return fenced[1];
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  return start >= 0 && end > start ? text.slice(start, end + 1) : text;
}

export function feedbackMessage(errors: string[]): string {
  return [
    "The map.json you sent could not be imported into Mind Map Tool. Please fix these problems and send the complete map.json again, in a single ```json code block:",
    "",
    ...errors.map((e) => `- ${e}`),
  ].join("\n");
}

function pointerKey(n: MapNode): string {
  return isPointer(n) ? `${n.id} ${n.subMap.folder}` : "";
}

/**
 * Validates an AI's reply against the current map (D48): schema first, then
 * the hand-off rules. New nodes get app ids (D51); the header keeps the
 * current save counter.
 */
export function checkAiResult(text: string, current: MindMap): AiImport {
  const parsed = parseMap(extractJson(text));
  if (!parsed.ok) return { ok: false, feedback: feedbackMessage(parsed.errors) };
  const map = parsed.map;

  const before = pointers(current.root).map(pointerKey).sort();
  const after = pointers(map.root).map(pointerKey).sort();
  if (JSON.stringify(before) !== JSON.stringify(after))
    return {
      ok: false,
      feedback: feedbackMessage([
        'Sub-map nodes (the ones with "subMap") were added, removed or changed. Keep them exactly as they were: they point to maps you cannot see.',
      ]),
    };

  // Ids the AI made up are not ours to keep: they become fresh app ids.
  const known = collectIds(current.root);
  const taken = new Set([...known, ...collectIds(map.root)]);
  // The root stays the root even if the AI renamed its id.
  if (!known.has(map.root.id) && !findNode(map.root, current.root.id)) map.root.id = current.root.id;
  const reassign = (n: MapNode) => {
    if (!known.has(n.id)) n.id = newId(taken);
    if (!isPointer(n)) n.children.forEach(reassign);
  };
  reassign(map.root);

  const result: MindMap = { ...map, version: current.version, updatedAt: current.updatedAt };
  return { ok: true, map: result, diff: diffMaps(current.root, result.root) };
}
