import type { Layout, LayoutNode } from "./layout";
import { anchorKey, directionOfKey, navigate, neighbours } from "./navigation";

function node(key: string, x: number, y: number, parentKey: string | null): LayoutNode {
  return { key, folder: "M", id: key, parentKey, depth: 0, x, y, width: 50, height: 30, title: key, hasNote: false, tags: [], collapsed: false, hasChildren: false, childCount: 0, level: 0, fontSize: 14, bold: false, hiddenCount: 0 };
}

//            up(0,-200)
// left(-200,-50)  root(0,0)  right1(200,-80)
// left2(-200, 80)            right2(200, 90)
const nodes = [
  node("root", 0, 0, null),
  node("up", 0, -200, "root"),
  node("right1", 200, -80, "root"),
  node("right2", 200, 90, "root"),
  node("left", -200, -50, "root"),
  node("leaf", 400, -80, "right1"),
];
const layout: Layout = {
  nodes,
  links: nodes.filter((n) => n.parentKey).map((n) => ({ from: n.parentKey as string, to: n.key })),
  byKey: new Map(nodes.map((n) => [n.key, n])),
  bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
};

describe("navigate", () => {
  it("selects the link in the arrow's direction, then follows it", () => {
    const link = navigate(layout, { kind: "node", key: "root" }, "right");
    expect(link).toEqual({ kind: "link", from: "root", to: "right1", dir: "right" });
    expect(navigate(layout, link, "right")).toEqual({ kind: "node", key: "right1" });
  });

  it("switches between links above and below with up/down", () => {
    const link = navigate(layout, { kind: "node", key: "root" }, "right");
    const below = navigate(layout, link, "down");
    expect(below).toMatchObject({ to: "right2" });
    expect(navigate(layout, below, "down")).toBe(below);
    expect(navigate(layout, below, "up")).toMatchObject({ to: "right1" });
  });

  it("goes back up a parent link", () => {
    const toParent = navigate(layout, { kind: "node", key: "leaf" }, "left");
    expect(toParent).toMatchObject({ to: "right1" });
  });

  it("picks a fresh link from the origin for another direction", () => {
    const link = navigate(layout, { kind: "node", key: "root" }, "right");
    expect(navigate(layout, link, "left")).toMatchObject({ from: "root", to: "left", dir: "left" });
    const upLink = navigate(layout, { kind: "node", key: "root" }, "up");
    expect(navigate(layout, upLink, "down")).toMatchObject({ to: "right2", dir: "down" });
  });

  it("steps onto the + bubble and back (D69, D73)", () => {
    // "up" has only its parent link below it, so its bubble points up
    const plus = navigate(layout, { kind: "node", key: "up" }, "up");
    expect(plus).toEqual({ kind: "plus", key: "up" });
    expect(navigate(layout, plus, "up")).toBe(plus);
    expect(navigate(layout, plus, "left")).toBe(plus);
    expect(navigate(layout, plus, "down")).toEqual({ kind: "node", key: "up" });
    // an arrow at right angles to the bubble finds nothing
    expect(navigate(layout, { kind: "node", key: "up" }, "right")).toEqual({ kind: "node", key: "up" });
    expect(anchorKey(plus)).toBe("up");
  });

  it("picks the bubble or the link, whichever lies closer to the arrow", () => {
    // the root's widest gap is below it; left2 is also roughly below, but further off
    expect(navigate(layout, { kind: "node", key: "root" }, "down")).toEqual({ kind: "plus", key: "root" });
    expect(navigate(layout, { kind: "node", key: "root" }, "right")).toMatchObject({ kind: "link", to: "right1" });
    // from the bubble, a sideways arrow follows a link from the node
    expect(navigate(layout, { kind: "plus", key: "root" }, "left")).toMatchObject({ kind: "link", from: "root" });
  });

  it("stays put when nothing lies that way", () => {
    const lost = { kind: "node", key: "nowhere" } as const;
    expect(navigate(layout, lost, "up")).toBe(lost);
    const link = navigate(layout, { kind: "node", key: "up" }, "down");
    expect(navigate(layout, link, "left")).toBe(link);
  });

  it("helpers", () => {
    expect(directionOfKey("ArrowUp")).toBe("up");
    expect(directionOfKey("a")).toBeNull();
    expect(neighbours(layout, "right1").map((n) => n.key).sort()).toEqual(["leaf", "root"]);
    expect(anchorKey({ kind: "link", from: "a", to: "b", dir: "up" })).toBe("a");
    expect(anchorKey({ kind: "node", key: "z" })).toBe("z");
  });
});
