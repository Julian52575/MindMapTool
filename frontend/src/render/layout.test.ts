import { emptyTopic } from "../model/tree";
import type { MapNode, MindMap, TopicNode } from "../model/types";
import { BASE_FONT, displayTitle, fontSizeFor, layoutMap, MAX_LEVEL, nodeKey, RING } from "./layout";

function t(id: string, children: MapNode[] = [], extra: Partial<TopicNode> = {}): TopicNode {
  return { ...emptyTopic(id, id.toUpperCase()), children, ...extra };
}
const ptr = (id: string, folder: string, visible = true): MapNode => ({ id, subMap: { folder, visible } });
const m = (root: TopicNode): MindMap => ({ schema: 1, version: 0, updatedAt: "", name: root.title, language: "en", root });

function lookup(maps: Record<string, MindMap>) {
  return (f: string) => maps[f] ?? null;
}

describe("layoutMap", () => {
  it("puts the root at the centre and the first child at the top, then clockwise", () => {
    const layout = layoutMap("M", lookup({ M: m(t("r", [t("a"), t("b"), t("c"), t("d")])) }))!;
    const at = (id: string) => layout.byKey.get(nodeKey("M", id))!;
    expect(at("r")).toMatchObject({ x: 0, y: 0, depth: 0 });
    const angle = (id: string) => (Math.atan2(at(id).y, at(id).x) * 180) / Math.PI;
    // the first child at 12 o'clock, then clockwise: top, right, bottom, left
    expect(angle("a")).toBeCloseTo(-90);
    expect(angle("b")).toBeCloseTo(0);
    expect(angle("c")).toBeCloseTo(90);
    expect(Math.abs(angle("d"))).toBeCloseTo(180);
    expect(Math.hypot(at("a").x, at("a").y)).toBeCloseTo(RING);
    expect(layout.links).toHaveLength(4);
  });

  it("returns null for an unknown map", () => {
    expect(layoutMap("X", lookup({}))).toBeNull();
  });

  it("gives deeper rings more room when crowded", () => {
    const many = Array.from({ length: 60 }, (_, i) => t(`c${i}`));
    const layout = layoutMap("M", lookup({ M: m(t("r", many)) }))!;
    const first = layout.nodes[1];
    expect(Math.hypot(first.x, first.y)).toBeGreaterThan(RING);
  });

  it("hides collapsed children unless expanding all, and inherits colours", () => {
    const maps = { M: m(t("r", [t("a", [t("x"), t("y")], { collapsed: true, colour: "red" })])) };
    const folded = layoutMap("M", lookup(maps))!;
    expect(folded.nodes.map((n) => n.id)).toEqual(["r", "a"]);
    expect(folded.byKey.get("M/a")?.hiddenCount).toBe(2);
    const all = layoutMap("M", lookup(maps), { expandAll: true })!;
    expect(all.nodes.map((n) => n.id)).toEqual(["r", "a", "x", "y"]);
    expect(all.byKey.get("M/x")?.colour).toBe("red");
    expect(all.bounds.maxX).toBeGreaterThan(all.bounds.minX);
  });

  it("renders a visible sub-map in place with the sub-map's own title", () => {
    const maps = {
      M: m(t("r", [{ id: "p", subMap: { folder: "S", visible: true }, colour: "blue" }])),
      S: m(t("s", [t("k")], { title: "Sub", icon: "🌱", note: "hi" })),
    };
    const layout = layoutMap("M", lookup(maps))!;
    expect(layout.byKey.get("M/p")).toMatchObject({ title: "Sub", icon: "🌱", hasNote: true, colour: "blue", pointer: { folder: "S", visible: true } });
    expect(layout.byKey.get("S/k")).toMatchObject({ parentKey: "M/p", folder: "S", colour: "blue" });
  });

  it("shows a hidden sub-map without its children", () => {
    const maps = { M: m(t("r", [ptr("p", "S", false)])), S: m(t("s", [t("k")])) };
    const layout = layoutMap("M", lookup(maps))!;
    expect(layout.byKey.get("M/p")?.hiddenCount).toBe(1);
    expect(layout.byKey.has("S/k")).toBe(false);
    expect(layoutMap("M", lookup(maps), { expandAll: true })!.byKey.has("S/k")).toBe(true);
  });

  it("marks missing sub-maps with their folder name", () => {
    const layout = layoutMap("M", lookup({ M: m(t("r", [ptr("p", "Gone")])) }))!;
    expect(layout.byKey.get("M/p")).toMatchObject({ title: "Gone", pointer: { marker: "missing" } });
  });

  it("renders each map once and stops cross-file cycles", () => {
    const maps = {
      M: m(t("r", [ptr("p1", "S"), ptr("p2", "S"), ptr("p3", "M")])),
      S: m(t("s", [ptr("back", "M")])),
    };
    const layout = layoutMap("M", lookup(maps))!;
    expect(layout.byKey.get("M/p2")?.pointer?.marker).toBe("elsewhere");
    expect(layout.byKey.get("M/p3")?.pointer?.marker).toBe("elsewhere");
    expect(layout.byKey.get("S/back")?.pointer?.marker).toBe("elsewhere");
  });

  it("keeps a collapsed sub-map root folded", () => {
    const maps = { M: m(t("r", [ptr("p", "S")])), S: m(t("s", [t("k")], { collapsed: true })) };
    expect(layoutMap("M", lookup(maps))!.byKey.get("M/p")).toMatchObject({ collapsed: true, hiddenCount: 1 });
  });
});

describe("branches fan outward", () => {
  // One big branch and one small one: the big one must not wrap round the main node.
  const tree = t("r", [
    t("big", [t("x1", [t("y1"), t("y2"), t("y3")]), t("x2", [t("z1", [t("w1"), t("w2"), t("w3")]), t("z2")]), t("x3"), t("x4", [t("v1")])]),
    t("small"),
  ]);
  const layout = layoutMap("M", lookup({ M: m(tree) }))!;
  const at = (id: string) => layout.byKey.get(`M/${id}`)!;

  it("keeps every child further out than its parent, along the parent's bearing", () => {
    for (const l of layout.links) {
      const p = layout.byKey.get(l.from)!;
      const c = layout.byKey.get(l.to)!;
      if (p.depth === 0) continue;
      const outward = ((c.x - p.x) * p.x + (c.y - p.y) * p.y) / Math.hypot(p.x, p.y);
      expect(outward).toBeGreaterThan(0);
      expect(Math.hypot(c.x, c.y)).toBeGreaterThan(Math.hypot(p.x, p.y));
    }
  });

  it("keeps a big branch on its own side of the main node", () => {
    expect(at("big").y).toBeLessThan(0);
    expect(at("small").y).toBeGreaterThan(0);
    for (const n of layout.nodes) if (n.depth >= 2) expect(n.y).toBeLessThan(0);
  });

  it("never overlaps two nodes", () => {
    const { nodes } = layout;
    for (let i = 0; i < nodes.length; i++)
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const apart = Math.abs(a.x - b.x) >= (a.width + b.width) / 2 || Math.abs(a.y - b.y) >= (a.height + b.height) / 2;
        expect(apart, `${a.id} overlaps ${b.id}`).toBe(true);
      }
  });
});

describe("node sizes", () => {
  it("grows a step per generation below a node, and the main node more, in bold", () => {
    // R → A → B → C: one step per generation below, plus the depth boost on A and B
    const layout = layoutMap("M", lookup({ M: m(t("r", [t("a", [t("b", [t("c")])])])) }))!;
    const at = (id: string) => layout.byKey.get(`M/${id}`)!;
    expect([at("c"), at("b"), at("a")].map((n) => n.level)).toEqual([0, 1, 2]);
    // each generation is a clearly visible step: about a fifth bigger
    expect([at("c"), at("b"), at("a")].map((n) => n.fontSize)).toEqual([BASE_FONT, 19, 26]);
    expect(at("r").fontSize).toBeGreaterThanOrEqual(29);
    expect(at("a").height / at("c").height).toBeGreaterThan(1.4);
    expect(at("r").bold).toBe(true);
    expect(at("a").height).toBeGreaterThan(at("b").height);
    expect([at("r").hasChildren, at("c").hasChildren]).toEqual([true, false]);
  });

  it("enlarges the first two depths, without passing the main node", () => {
    const layout = layoutMap("M", lookup({ M: m(t("r", [t("a"), t("b", [t("c", [t("d")])])])) }))!;
    const size = (id: string) => layout.byKey.get(`M/${id}`)!.fontSize;
    // a and d are both leaves: only their depth differs
    expect([size("a"), size("d")]).toEqual([18, BASE_FONT]);
    expect(fontSizeFor(0, 2)).toBe(16);
    expect(fontSizeFor(MAX_LEVEL, 1)).toBeLessThan(fontSizeFor(MAX_LEVEL + 1, 0));
  });

  it("counts depth through a sub-map", () => {
    const maps = { M: m(t("r", [ptr("p", "S")])), S: m(t("s", [t("k", [t("l")])])) };
    const layout = layoutMap("M", lookup(maps))!;
    expect(layout.byKey.get("S/k")?.fontSize).toBe(fontSizeFor(1, 2));
    expect(layout.byKey.get("S/l")?.fontSize).toBe(BASE_FONT);
  });

  it("keeps the size of a folded node and caps very deep trees", () => {
    let deep = t("leaf");
    for (let i = 0; i < 12; i++) deep = t(`n${i}`, [deep]);
    const folded = { ...deep, collapsed: true };
    const layout = layoutMap("M", lookup({ M: m(t("r", [folded])) }))!;
    expect(layout.byKey.get(`M/${folded.id}`)).toMatchObject({ level: 12, fontSize: fontSizeFor(MAX_LEVEL, 1), hasChildren: true });
  });

  it("sizes a sub-map node by the sub-map, which cannot loop back", () => {
    const maps = { M: m(t("r", [ptr("p", "S", false)])), S: m(t("s", [t("k", [ptr("back", "M")])])) };
    expect(layoutMap("M", lookup(maps))!.byKey.get("M/p")).toMatchObject({ level: 2, hasChildren: true });
  });
});

describe("displayTitle", () => {
  it("keeps long titles whole and shows an ellipsis for empty ones", () => {
    expect(displayTitle("  ")).toBe("…");
    expect(displayTitle("x".repeat(40))).toHaveLength(40);
  });
});
