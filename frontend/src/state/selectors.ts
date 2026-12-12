import { useEffect, useState } from "react";
import { findNode, updateTopic } from "../model/tree";
import type { MapNode, MindMap, PointerNode, TopicNode } from "../model/types";
import { isPointer } from "../model/types";
import type { ResolvedTheme } from "../render/palette";
import type { MapRecord } from "../storage/record";
import type { ThemeSetting } from "../storage/settings";

/** Every tag used in the loaded maps, sorted: a tag lives only as long as some node carries it. */
export function allTags(maps: Record<string, MapRecord>): string[] {
  const out = new Set<string>();
  const visit = (n: MapNode) => {
    if (isPointer(n)) return;
    n.tags.forEach((tag) => out.add(tag));
    n.children.forEach(visit);
  };
  Object.values(maps).forEach((r) => visit(r.map.root));
  return [...out].sort((a, b) => a.localeCompare(b));
}

export function splitKey(key: string): { folder: string; id: string } {
  const i = key.lastIndexOf("/");
  return { folder: key.slice(0, i), id: key.slice(i + 1) };
}

export interface Target {
  key: string;
  folder: string;
  node: MapNode;
  pointer: PointerNode | null;
  /** Where title and note edits go: the node itself, or a pointer's sub-map root (requirement 6). */
  edit: { folder: string; node: TopicNode } | null;
}

export function resolveTarget(maps: Record<string, MapRecord>, key: string): Target | null {
  const { folder, id } = splitKey(key);
  const record = maps[folder];
  const node = record && findNode(record.map.root, id);
  if (!node) return null;
  if (!isPointer(node)) return { key, folder, node, pointer: null, edit: { folder, node } };
  const sub = maps[node.subMap.folder];
  return { key, folder, node, pointer: node, edit: sub ? { folder: node.subMap.folder, node: sub.map.root } : null };
}

/** The change that retitles a target; the root title doubles as the map's display name, the folder never changes (D10). */
export function renameChange(maps: Record<string, MapRecord>, target: Target, title: string): { folder: string; after: MindMap } | null {
  const edit = target.edit;
  const record = edit && maps[edit.folder];
  if (!edit || !record || title === edit.node.title) return null;
  const after = { ...record.map, root: updateTopic(record.map.root, edit.node.id, { title }) };
  if (edit.node.id === record.map.root.id) after.name = title.trim() || edit.folder;
  return { folder: edit.folder, after };
}

function systemTheme(): ResolvedTheme {
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function useResolvedTheme(setting: ThemeSetting): ResolvedTheme {
  const [system, setSystem] = useState(systemTheme);
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const on = () => setSystem(mq.matches ? "dark" : "light");
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return setting === "system" ? system : setting;
}
