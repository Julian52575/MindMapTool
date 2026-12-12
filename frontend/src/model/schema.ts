import { collectIds, newId } from "./ids";
import type { MapNode, MindMap, PointerNode, TopicNode } from "./types";
import { isColour, isPointer, SCHEMA_VERSION } from "./types";

export type ParseResult = { ok: true; map: MindMap } | { ok: false; errors: string[] };

const MAX_DEPTH = 200;
export const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
const TOPIC_KEYS = new Set(["id", "title", "note", "colour", "icon", "tags", "collapsed", "children"]);
const POINTER_KEYS = new Set(["id", "subMap", "colour"]);

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Folder names are path segments under MindMapTool/ (D4). */
export function isValidFolderName(name: string): boolean {
  return name.trim() === name && name !== "" && name !== "." && name !== ".." && !/[/\\:*?"<>|]/.test(name) && !hasControlChars(name);
}

export function hasControlChars(s: string): boolean {
  return [...s].some((c) => (c.codePointAt(0) as number) < 0x20);
}

class Parser {
  errors: string[] = [];
  seen = new Set<string>();
  missing: MapNode[] = [];

  node(raw: unknown, path: string, depth: number): MapNode | null {
    if (!isObject(raw)) return this.fail(path, "must be an object");
    if (depth > MAX_DEPTH) return this.fail(path, `is nested deeper than ${MAX_DEPTH} levels`);
    const id = this.id(raw.id, path);
    if ("subMap" in raw) return this.pointer(raw, path, id);
    return this.topic(raw, path, depth, id);
  }

  id(raw: unknown, path: string): string {
    if (raw === undefined) return "";
    if (typeof raw !== "string" || raw === "") {
      this.fail(path, '"id" must be a non-empty string when present');
      return "";
    }
    if (this.seen.has(raw)) this.fail(path, `"id" ${JSON.stringify(raw)} is used by more than one node`);
    this.seen.add(raw);
    return raw;
  }

  pointer(raw: Record<string, unknown>, path: string, id: string): PointerNode | null {
    const extra = Object.keys(raw).filter((k) => !POINTER_KEYS.has(k));
    if (extra.length) this.fail(path, `a sub-map node has no ${extra.map((k) => `"${k}"`).join(", ")} of its own`);
    const sub = raw.subMap;
    if (!isObject(sub)) return this.fail(`${path}.subMap`, "must be an object");
    if (typeof sub.folder !== "string" || !isValidFolderName(sub.folder))
      return this.fail(`${path}.subMap.folder`, "must be a folder name");
    if (sub.visible !== undefined && typeof sub.visible !== "boolean")
      return this.fail(`${path}.subMap.visible`, "must be true or false");
    const node: PointerNode = { id, subMap: { folder: sub.folder, visible: sub.visible === true } };
    if (isColour(raw.colour)) node.colour = raw.colour;
    if (!id) this.missing.push(node);
    return node;
  }

  topic(raw: Record<string, unknown>, path: string, depth: number, id: string): TopicNode | null {
    for (const k of Object.keys(raw)) if (!TOPIC_KEYS.has(k)) this.fail(path, `unknown field "${k}"`);
    if (typeof raw.title !== "string") return this.fail(`${path}.title`, "must be a string");
    if (raw.note !== undefined && typeof raw.note !== "string") this.fail(`${path}.note`, "must be a string");
    if (raw.collapsed !== undefined && typeof raw.collapsed !== "boolean")
      this.fail(`${path}.collapsed`, "must be true or false");
    let tags: string[] = [];
    if (raw.tags !== undefined) {
      if (!Array.isArray(raw.tags) || raw.tags.some((t) => typeof t !== "string"))
        this.fail(`${path}.tags`, "must be an array of strings");
      else tags = raw.tags as string[];
    }
    const children: MapNode[] = [];
    if (raw.children !== undefined) {
      if (!Array.isArray(raw.children)) this.fail(`${path}.children`, "must be an array");
      else
        raw.children.forEach((c, i) => {
          const child = this.node(c, `${path}.children[${i}]`, depth + 1);
          if (child) children.push(child);
        });
    }
    const node: TopicNode = {
      id,
      title: raw.title,
      note: typeof raw.note === "string" ? raw.note : "",
      tags,
      collapsed: raw.collapsed === true,
      children,
    };
    // Unknown colours and non-emoji icons are ignored, not errors (D57, D58).
    if (isColour(raw.colour)) node.colour = raw.colour;
    if (typeof raw.icon === "string" && EMOJI.test(raw.icon)) node.icon = raw.icon;
    if (!id) this.missing.push(node);
    return node;
  }

  fail(path: string, message: string): null {
    this.errors.push(`${path} ${message}`);
    return null;
  }
}

/** Validates map.json content (text or parsed) and assigns ids to nodes that lack one (D51). */
export function parseMap(input: unknown): ParseResult {
  let raw = input;
  if (typeof input === "string") {
    try {
      raw = JSON.parse(input);
    } catch (e) {
      return { ok: false, errors: [`The text is not valid JSON: ${(e as Error).message}`] };
    }
  }
  if (!isObject(raw)) return { ok: false, errors: ["The top level must be a JSON object."] };
  const p = new Parser();
  if (raw.schema !== undefined && raw.schema !== SCHEMA_VERSION) p.fail("schema", `must be ${SCHEMA_VERSION}`);
  if (raw.version !== undefined && !(Number.isInteger(raw.version) && (raw.version as number) >= 0))
    p.fail("version", "must be a non-negative integer");
  for (const k of ["name", "language", "updatedAt"] as const)
    if (raw[k] !== undefined && typeof raw[k] !== "string") p.fail(k, "must be a string");
  if (raw.root === undefined) p.fail("root", "is missing");
  const root = raw.root === undefined ? null : p.node(raw.root, "root", 0);
  if (root && isPointer(root)) p.fail("root", "cannot be a sub-map node");
  if (p.errors.length || !root || isPointer(root)) return { ok: false, errors: p.errors };

  const taken = collectIds(root);
  for (const n of p.missing) n.id = newId(taken);
  return {
    ok: true,
    map: {
      schema: SCHEMA_VERSION,
      version: typeof raw.version === "number" ? raw.version : 0,
      updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date().toISOString(),
      name: typeof raw.name === "string" && raw.name.trim() ? raw.name : root.title || "Untitled",
      language: typeof raw.language === "string" && raw.language ? raw.language : "en",
      root,
    },
  };
}

function nodeJson(node: MapNode): Record<string, unknown> {
  if (isPointer(node)) {
    const out: Record<string, unknown> = { id: node.id, subMap: { ...node.subMap } };
    if (node.colour) out.colour = node.colour;
    return out;
  }
  const out: Record<string, unknown> = { id: node.id, title: node.title, note: node.note };
  if (node.colour) out.colour = node.colour;
  if (node.icon) out.icon = node.icon;
  if (node.tags.length) out.tags = node.tags;
  if (node.collapsed) out.collapsed = true;
  if (node.children.length) out.children = node.children.map(nodeJson);
  return out;
}

/** map.json text with the header in the D60 order. */
export function serializeMap(map: MindMap): string {
  return `${JSON.stringify(
    {
      schema: map.schema,
      version: map.version,
      updatedAt: map.updatedAt,
      name: map.name,
      language: map.language,
      root: nodeJson(map.root),
    },
    null,
    2,
  )}\n`;
}
