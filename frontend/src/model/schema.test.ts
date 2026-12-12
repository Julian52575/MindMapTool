import { isValidFolderName, parseMap, serializeMap } from "./schema";
import type { TopicNode } from "./types";

const SPEC_EXAMPLE = {
  schema: 1,
  name: "Photosynthesis",
  language: "en",
  version: 3,
  updatedAt: "2026-12-12T10:00:00Z",
  root: {
    id: "n1",
    title: "Photosynthesis",
    note: "Plants turn **light** into sugar.",
    colour: "green",
    icon: "🌱",
    tags: ["biology"],
    collapsed: false,
    children: [
      { id: "n2", title: "Light reactions", note: "" },
      { id: "n3", subMap: { folder: "Calvin-cycle", visible: false } },
    ],
  },
};

function ok(input: unknown) {
  const r = parseMap(input);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  return r.map;
}

function errors(input: unknown): string[] {
  const r = parseMap(input);
  if (r.ok) throw new Error("expected errors");
  return r.errors;
}

describe("parseMap", () => {
  it("reads the specification example", () => {
    const map = ok(SPEC_EXAMPLE);
    expect(map.version).toBe(3);
    expect(map.root.icon).toBe("🌱");
    expect(map.root.children[1]).toEqual({ id: "n3", subMap: { folder: "Calvin-cycle", visible: false } });
  });

  it("parses text and reports invalid JSON", () => {
    expect(ok(JSON.stringify(SPEC_EXAMPLE)).name).toBe("Photosynthesis");
    expect(errors("{nope")[0]).toMatch(/not valid JSON/);
    expect(errors("[]")).toEqual(["The top level must be a JSON object."]);
  });

  it("assigns ids to nodes without one and keeps existing ids", () => {
    const map = ok({ root: { title: "A", children: [{ title: "B" }, { id: "x", title: "C" }, { subMap: { folder: "S" } }] } });
    const ids = [map.root.id, ...map.root.children.map((c) => c.id)];
    expect(new Set(ids).size).toBe(4);
    expect(ids[2]).toBe("x");
    expect(ids.every((id) => id.length > 0)).toBe(true);
  });

  it("fills header defaults", () => {
    const map = ok({ root: { title: "Root" } });
    expect(map).toMatchObject({ schema: 1, version: 0, name: "Root", language: "en" });
    expect(ok({ root: { title: "" } }).name).toBe("Untitled");
  });

  it("ignores unknown colours and non-emoji icons", () => {
    const map = ok({ root: { title: "A", colour: "chartreuse", icon: "x" } });
    expect(map.root.colour).toBeUndefined();
    expect(map.root.icon).toBeUndefined();
  });

  it("collects every error with its path", () => {
    const errs = errors({
      schema: 2,
      version: -1,
      name: 3,
      root: {
        id: 5,
        title: "A",
        note: 1,
        tags: [1],
        collapsed: "no",
        bogus: true,
        children: [{ note: "no title" }, "str", { id: "d", title: "x" }, { id: "d", title: "y" }],
      },
    });
    expect(errs).toEqual(
      expect.arrayContaining([
        "schema must be 1",
        "version must be a non-negative integer",
        "name must be a string",
        'root "id" must be a non-empty string when present',
        'root unknown field "bogus"',
        "root.note must be a string",
        "root.tags must be an array of strings",
        "root.collapsed must be true or false",
        "root.children[0].title must be a string",
        "root.children[1] must be an object",
        'root.children[3] "id" "d" is used by more than one node',
      ]),
    );
  });

  it("rejects malformed sub-map nodes", () => {
    const errs = errors({
      root: {
        title: "A",
        children: [
          { subMap: { folder: "S" }, title: "no" },
          { subMap: "S" },
          { subMap: { folder: "../x" } },
          { subMap: { folder: "S", visible: "yes" } },
        ],
        // children must be an array: checked on another node
      },
    });
    expect(errs).toEqual([
      'root.children[0] a sub-map node has no "title" of its own',
      "root.children[1].subMap must be an object",
      "root.children[2].subMap.folder must be a folder name",
      "root.children[3].subMap.visible must be true or false",
    ]);
    expect(errors({ root: { subMap: { folder: "S" } } })).toEqual(["root cannot be a sub-map node"]);
    expect(errors({})).toEqual(["root is missing"]);
    expect(errors({ root: { title: "A", children: {} } })).toEqual(["root.children must be an array"]);
  });

  it("refuses absurdly deep nesting instead of overflowing the stack", () => {
    let node: Record<string, unknown> = { title: "leaf" };
    for (let i = 0; i < 250; i++) node = { title: `l${i}`, children: [node] };
    expect(errors({ root: node }).some((e) => e.includes("nested deeper"))).toBe(true);
  });
});

describe("serializeMap", () => {
  it("writes the header in the documented order and round-trips", () => {
    const map = ok(SPEC_EXAMPLE);
    const text = serializeMap(map);
    expect(Object.keys(JSON.parse(text))).toEqual(["schema", "version", "updatedAt", "name", "language", "root"]);
    expect(ok(text)).toEqual(map);
  });

  it("omits empty optional fields", () => {
    const root: TopicNode = { id: "a", title: "A", note: "", tags: [], collapsed: false, children: [] };
    const json = JSON.parse(serializeMap({ schema: 1, version: 0, updatedAt: "t", name: "A", language: "en", root }));
    expect(json.root).toEqual({ id: "a", title: "A", note: "" });
  });
});

describe("isValidFolderName", () => {
  it.each([
    ["Calvin-cycle", true],
    ["", false],
    [" a", false],
    ["..", false],
    ["a/b", false],
    ["a:b", false],
  ])("%j → %s", (name, expected) => {
    expect(isValidFolderName(name)).toBe(expected);
  });
});
