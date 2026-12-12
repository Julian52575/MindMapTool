export const PALETTE = ["red", "orange", "yellow", "green", "teal", "blue", "purple", "pink", "gray"] as const;
export type Colour = (typeof PALETTE)[number];

export const SCHEMA_VERSION = 1;

export interface TopicNode {
  id: string;
  title: string;
  note: string;
  colour?: Colour;
  icon?: string;
  tags: string[];
  collapsed: boolean;
  children: MapNode[];
}

/** A pointer to another map's folder (D59): its title and note come from that map's root. */
export interface PointerNode {
  id: string;
  subMap: { folder: string; visible: boolean };
  colour?: Colour;
}

export type MapNode = TopicNode | PointerNode;

export interface MindMap {
  schema: typeof SCHEMA_VERSION;
  version: number;
  updatedAt: string;
  name: string;
  language: string;
  root: TopicNode;
}

export function isPointer(node: MapNode): node is PointerNode {
  return "subMap" in node;
}

export function isColour(value: unknown): value is Colour {
  return typeof value === "string" && (PALETTE as readonly string[]).includes(value);
}

/** Most children a node can be given from the app (D77); larger imported maps still open. */
export const MAX_CHILDREN = 8;
