import { parseMap, serializeMap } from "../model/schema";
import { emptyTopic } from "../model/tree";
import type { MindMap } from "../model/types";
import { buildPrompt, languageName, prepareHandoff, SHOWCASE } from "./prompt";
import { AI_TOOLS, LINK_CAP } from "./tools";

const claude = AI_TOOLS.find((t) => t.id === "claude")!;
const gemini = AI_TOOLS.find((t) => t.id === "gemini")!;

function map(children = 1, noteSize = 0): MindMap {
  return {
    schema: 1,
    version: 2,
    updatedAt: "2026-01-01T00:00:00.000Z",
    name: "Photosynthesis",
    language: "en",
    root: {
      ...emptyTopic("r", "Photosynthesis"),
      children: Array.from({ length: children }, (_, i) => ({ ...emptyTopic(`c${i}`, `Child ${i}`), note: "x".repeat(noteSize) })),
    },
  };
}

describe("buildPrompt", () => {
  it("explains the format, the rules and the language, and ends with the user's section", () => {
    const p = buildPrompt({ map: map(), language: "fr", attached: false });
    expect(p).toContain("Mind Map Tool");
    expect(p).toContain("red, orange, yellow, green, teal, blue, purple, pink, gray");
    expect(p).toContain("Keep every existing \"id\"");
    expect(p).toContain("Do not modify, move, add or remove sub-map nodes");
    expect(p).toContain("in French (fr)");
    expect(p).toContain(serializeMap(map()).trimEnd());
    expect(p.trimEnd().split("\n\n").pop()).toMatch(/^\(Add here what you cannot deduce/);
  });

  it("uses the showcase for an empty map and says not to keep it", () => {
    const empty = { ...map(0) };
    const p = buildPrompt({ map: empty, language: "en", attached: false });
    expect(p).toContain("Do not keep any of its placeholder content");
    expect(p).toContain('"Example topic"');
    expect(parseMap(SHOWCASE).ok).toBe(true);
  });

  it("refers to the attachment instead of embedding the map", () => {
    const p = buildPrompt({ map: map(), language: "en", attached: true });
    expect(p).toContain("attached map.json");
    expect(p).not.toContain('"Child 0"');
  });
});

describe("languageName", () => {
  it("names a code, or keeps it when unknown", () => {
    expect(languageName("en-GB")).toBe("British English (en-GB)");
    expect(languageName("not a code!")).toBe("not a code!");
  });
});

describe("prepareHandoff", () => {
  it("embeds the map when the link is short enough", () => {
    const h = prepareHandoff(claude, map(), "en");
    expect(h.attachment).toBeNull();
    expect(h.link.kind).toBe("link");
    expect(decodeURIComponent(h.link.url)).toContain('"Child 0"');
  });

  it("asks for an attachment when the map makes the link too long", () => {
    const big = map(40, 200);
    const h = prepareHandoff(claude, big, "en");
    expect(h.attachment).toBe(serializeMap(big));
    expect(h.prompt).toContain("attached map.json");
    expect(h.link.kind).toBe("link");
    expect(h.link.url.length).toBeLessThanOrEqual(LINK_CAP);
  });

  it("opens the home page of a tool without pre-fill, keeping the full prompt to copy", () => {
    const h = prepareHandoff(gemini, map(40, 200), "en");
    expect(h).toMatchObject({ attachment: null, link: { kind: "home", url: gemini.home } });
    expect(h.prompt).toContain('"Child 39"');
  });
});
