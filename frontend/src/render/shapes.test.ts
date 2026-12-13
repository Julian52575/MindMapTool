import { emptyTopic } from "../model/tree";
import type { MapNode, MindMap, TopicNode } from "../model/types";
import { layoutMap } from "./layout";
import { countEmoji, insertionIndex, nodeShape, plusAngle, plusPosition, plusRadius } from "./shapes";

const t = (id: string, children: MapNode[] = []): TopicNode => ({ ...emptyTopic(id, id.toUpperCase()), children });
const lay = (root: TopicNode) => {
  const map: MindMap = { schema: 1, version: 0, updatedAt: "", name: "M", language: "en", root };
  return layoutMap("M", (f) => (f === "M" ? map : null))!;
};

describe("countEmoji", () => {
  it("writes counts as keycap emoji", () => {
    expect(countEmoji(0)).toBe("");
    expect(countEmoji(3)).toBe("3️⃣");
    expect(countEmoji(10)).toBe("🔟");
    expect(countEmoji(12)).toBe("1️⃣2️⃣");
  });
});

describe("node shapes", () => {
  it("draws parents as ovals and leaves as rectangles, the main node bold", () => {
    const layout = lay(t("r", [t("a", [t("b")])]));
    const shape = (id: string) => nodeShape(layout.byKey.get(`M/${id}`)!, "light");
    expect(shape("a").rx).toBe(shape("a").height / 2);
    expect(shape("b").rx).toBe(5);
    expect(shape("r").bold).toBe(true);
    expect(shape("a").bold).toBe(false);
  });

  it("counts folded children in the corner", () => {
    const layout = lay(t("r", [{ ...t("a", [t("x"), t("y")]), collapsed: true }]));
    const a = nodeShape(layout.byKey.get("M/a")!, "light");
    expect(a.count).toBe("2️⃣");
    // still an oval: it has children, only hidden
    expect(a.rx).toBe(a.height / 2);
  });
});

describe("the + bubble (D69, D77)", () => {
  const near = (a: number | null, b: number) => expect(Math.cos((a ?? NaN) - b)).toBeCloseTo(1, 6);

  it("points up on a lone main node, away from a single link, else into the widest gap", () => {
    near(plusAngle(lay(t("r")), "M/r"), -Math.PI / 2);
    const two = lay(t("r", [t("a"), t("b")]));
    // children up and down: both gaps are equal, the first found (to the left) wins
    near(plusAngle(two, "M/r"), Math.PI);
    // "a" has only its parent link, below it
    near(plusAngle(two, "M/a"), -Math.PI / 2);
    expect(plusAngle(two, "M/nope")).toBeNull();
  });

  it("is gone on full nodes and sub-map nodes", () => {
    expect(plusAngle(lay(t("r", Array.from({ length: 8 }, (_, i) => t(`k${i}`)))), "M/r")).toBeNull();
    expect(plusAngle(lay(t("r", Array.from({ length: 7 }, (_, i) => t(`k${i}`)))), "M/r")).not.toBeNull();
    const map: MindMap = { schema: 1, version: 0, updatedAt: "", name: "M", language: "en", root: t("r", [{ id: "p", subMap: { folder: "S", visible: true } }]) };
    expect(plusAngle(layoutMap("M", (f) => (f === "M" ? map : null))!, "M/p")).toBeNull();
  });

  it("grows with its node", () => {
    const layout = lay(t("r", [t("a", [t("b", [t("c")])])]));
    const radius = (id: string) => plusRadius(nodeShape(layout.byKey.get(`M/${id}`)!, "light"));
    expect(radius("c")).toBe(11);
    expect(radius("b")).toBeGreaterThan(radius("c"));
    expect(radius("a")).toBeGreaterThan(radius("b"));
    expect(radius("r")).toBeGreaterThan(radius("a"));
  });

  it("sits just off the node's box along its angle", () => {
    const s = nodeShape(lay(t("r")).nodes[0], "light");
    const gap = plusRadius(s) * 1.2;
    const cx = s.x + s.width / 2;
    const cy = s.y + s.height / 2;
    const up = plusPosition(s, -Math.PI / 2);
    expect(up.x).toBeCloseTo(cx);
    expect(up.y).toBeCloseTo(s.y - gap);
    expect(plusPosition(s, 0)).toEqual({ x: s.x + s.width + gap, y: cy });
    // a diagonal leaves through the nearer edge, here the top
    const diag = plusPosition(s, -Math.PI / 4);
    expect(diag.y).toBeLessThan(s.y);
  });

  it("inserts the new child where the bubble falls in the clockwise order", () => {
    const two = lay(t("r", [t("a"), t("b")]));
    // a at the top, b at the bottom: the right gap is between them, the left gap after b
    expect(insertionIndex(two, "M/r", 0)).toBe(1);
    expect(insertionIndex(two, "M/r", Math.PI)).toBe(2);
    expect(insertionIndex(lay(t("r")), "M/r", 0)).toBe(0);
    expect(insertionIndex(lay(t("r", [t("a")])), "M/r", Math.PI / 2)).toBe(1);
    const deep = lay(t("r", [t("a", [t("x"), t("y")])]));
    expect(insertionIndex(deep, "M/a", plusAngle(deep, "M/a")!)).toBeGreaterThanOrEqual(0);
    expect(insertionIndex(deep, "M/zz", 0)).toBe(0);
    // a folded node appends after its hidden children
    const folded = lay(t("r", [{ ...t("a", [t("x"), t("y")]), collapsed: true }]));
    expect(insertionIndex(folded, "M/a", 0)).toBe(2);
  });
});
