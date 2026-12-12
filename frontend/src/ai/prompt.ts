import { serializeMap } from "../model/schema";
import { isEmptyMap } from "../model/tree";
import type { MindMap } from "../model/types";
import { PALETTE } from "../model/types";
import type { AiTool } from "./tools";
import { buildLink } from "./tools";

/** Shown to the AI when the map is empty (D53): the structure, not content to keep. */
export const SHOWCASE: MindMap = {
  schema: 1,
  version: 0,
  updatedAt: "2026-01-01T00:00:00Z",
  name: "Example topic",
  language: "en",
  root: {
    id: "n1",
    title: "Example topic",
    note: "A short **Markdown** note about the central idea.",
    colour: "blue",
    icon: "💡",
    tags: ["example"],
    collapsed: false,
    children: [
      {
        id: "n2",
        title: "First branch",
        note: "Notes can hold lists:\n\n- one point\n- another point",
        colour: "green",
        tags: [],
        collapsed: false,
        children: [
          { id: "n3", title: "A detail", note: "", tags: [], collapsed: false, children: [] },
          { id: "n4", title: "Another detail", note: "With a [link](https://example.org).", tags: [], collapsed: false, children: [] },
        ],
      },
      { id: "n5", title: "Second branch", note: "", icon: "📌", colour: "orange", tags: [], collapsed: false, children: [] },
    ],
  },
};

/** "French (fr)" for a BCP 47 code, or the code alone when the browser cannot name it. */
export function languageName(code: string): string {
  try {
    const name = new Intl.DisplayNames(["en"], { type: "language" }).of(code);
    return name && name !== code ? `${name} (${code})` : code;
  } catch {
    return code;
  }
}

const FORMAT = `## The map.json format

- Header, in this order: "schema" (always 1), "version", "updatedAt", "name" (display name), "language" (BCP 47 code of the content), then "root".
- A node has: "id", "title" (short), "note" (Markdown, may be ""), and optionally "colour", "icon", "tags" (array of strings), "collapsed" (true/false) and "children" (array of nodes).
- Child order is the clockwise order around the parent in the radial layout.
- "colour" is one of: ${PALETTE.join(", ")}. A child inherits its parent's colour unless it sets its own. Other colour names are ignored.
- "icon" is a single emoji character.
- A node of the form {"id": "...", "subMap": {"folder": "...", "visible": false}} points to another map stored elsewhere. It has no title, note or children of its own.
- The structure is a pure tree: no cross-links between nodes.`;

const RULES = (language: string) => `## Rules

1. Keep every existing "id" exactly as it is. Do not invent ids for new nodes: leave "id" out and the app assigns one.
2. Do not modify, move, add or remove sub-map nodes (the ones with "subMap"): they point to maps you cannot see.
3. Write every title and note in ${language}.
4. Notes are Markdown without HTML and without images. Links must start with https://.
5. Reply with the complete map.json in a single \`\`\`json code block, with nothing left out, then at most a few lines of explanation.`;

export interface PromptInput {
  map: MindMap;
  /** `navigator.language` (D55). */
  language: string;
  /** The map travels as an attached file instead of inside the prompt (D46). */
  attached: boolean;
}

/** The English prompt that explains the app and the format to an AI tool (D44, D54). */
export function buildPrompt({ map, language, attached }: PromptInput): string {
  const empty = isEmptyMap(map.root);
  const intro = `You are helping me with Mind Map Tool, a web app for building mind maps and learning from them node by node. Each map is stored as a JSON file, map.json, which the app imports back after validating it and showing me what changed.`;
  const task = empty
    ? `## The map\n\nMy map is still empty. Here is a showcase map.json that only demonstrates the structure. Do not keep any of its placeholder content: build a new map from scratch for my request below.\n\n\`\`\`json\n${serializeMap(SHOWCASE).trimEnd()}\n\`\`\``
    : attached
      ? `## The map\n\nMy current map is in the attached map.json. Review or extend it as my request below says, and give back the updated file.`
      : `## The map\n\nHere is my current map. Review or extend it as my request below says, and give back the updated file.\n\n\`\`\`json\n${serializeMap(map).trimEnd()}\n\`\`\``;
  const ask = `## My request\n\n(Add here what you cannot deduce from the map: the goal of this work, who it is for, how deep it should go…)\n`;
  return [intro, FORMAT, RULES(languageName(language)), task, ask].join("\n\n");
}

export interface Handoff {
  prompt: string;
  /** map.json to download for the user to attach, when it does not fit in the link. */
  attachment: string | null;
  link: ReturnType<typeof buildLink>;
}

/** Embeds the map when the link stays short enough, otherwise asks the user to attach it (D46). */
export function prepareHandoff(tool: Pick<AiTool, "link" | "home">, map: MindMap, language: string): Handoff {
  const prompt = buildPrompt({ map, language, attached: false });
  const link = buildLink(tool, prompt);
  if (link.kind !== "long" || isEmptyMap(map.root)) return { prompt, attachment: null, link };
  const short = buildPrompt({ map, language, attached: true });
  return { prompt: short, attachment: serializeMap(map), link: buildLink(tool, short) };
}
