import {
  addChild,
  addSibling,
  emptyTopic,
  findNode,
  findParent,
  hasRoom,
  insertChild,
  isEmptyMap,
  moveNode,
  countDescendants,
  hasGrandchildren,
  pathTo,
  pointers,
  removeNode,
  reorder,
  updatePointer,
  updateTopic,
  walk,
} from "./tree";
import type { MapNode, TopicNode } from "./types";

function t(id: string, children: MapNode[] = []): TopicNode {
  return { ...emptyTopic(id, id.toUpperCase()), children };
}

// a ─┬ b ─┬ d
//    │    └ e
//    ├ c
//    └ p (sub-map)
const tree = () => t("a", [t("b", [t("d"), t("e")]), t("c"), { id: "p", subMap: { folder: "S", visible: true } }]);

describe("tree queries", () => {
  it("finds nodes, parents and paths", () => {
    const root = tree();
    expect(findNode(root, "e")?.id).toBe("e");
    expect(findNode(root, "zz")).toBeNull();
    expect(findParent(root, "e")?.id).toBe("b");
    expect(findParent(root, "a")).toBeNull();
    expect(pathTo(root, "e")?.map((n) => n.id)).toEqual(["a", "b"]);
    expect(pathTo(root, "zz")).toBeNull();
    expect(pointers(root).map((p) => p.subMap.folder)).toEqual(["S"]);
  });

  it("tells an empty map", () => {
    expect(isEmptyMap(t("a"))).toBe(true);
    expect(isEmptyMap({ ...t("a"), note: "x" })).toBe(false);
    expect(isEmptyMap(tree())).toBe(false);
  });
});

describe("tree edits", () => {
  it("updates a topic immutably and drops cleared fields", () => {
    const root = tree();
    const next = updateTopic(root, "d", { title: "Dee", colour: "red", icon: "🌱" });
    expect(findNode(next, "d")).toMatchObject({ title: "Dee", colour: "red" });
    expect(findNode(root, "d")).toMatchObject({ title: "D" });
    expect(next.children[1]).toBe(root.children[1]);
    const cleared = updateTopic(next, "d", { colour: undefined, icon: "" });
    expect(findNode(cleared, "d")).not.toHaveProperty("colour");
    expect(findNode(cleared, "d")).not.toHaveProperty("icon");
    expect(updateTopic(root, "a", { title: "Root" }).title).toBe("Root");
    expect(updateTopic(root, "p", { title: "x" }).children[2]).toBe(root.children[2]);
  });

  it("updates a pointer", () => {
    const root = tree();
    const hidden = updatePointer(root, "p", { visible: false, colour: "blue" });
    expect(findNode(hidden, "p")).toEqual({ id: "p", subMap: { folder: "S", visible: false }, colour: "blue" });
    expect(findNode(updatePointer(hidden, "p", { colour: null }), "p")).not.toHaveProperty("colour");
    expect(updatePointer(root, "c", { visible: false }).children[1]).toBe(root.children[1]);
  });

  it("adds children and siblings with fresh ids", () => {
    const { root, id } = addChild(tree(), "c", "New")!;
    expect(findParent(root, id)?.id).toBe("c");
    const sib = addSibling(root, "d", "Sib");
    expect(sib && findParent(sib.root, sib.id)?.children.map((n) => n.id)).toEqual(["d", sib?.id, "e"]);
    expect(addSibling(root, "a")).toBeNull();
    expect(() => insertChild(tree(), "p", t("x"))).toThrow();
  });

  it("caps a node at eight children, for adding and moving alike (D77)", () => {
    let root = t("r", [t("full", Array.from({ length: 8 }, (_, i) => t(`k${i}`))), t("other")]);
    expect(hasRoom(root, "full")).toBe(false);
    expect(hasRoom(root, "r")).toBe(true);
    expect(hasRoom(root, "nope")).toBe(false);
    expect(addChild(root, "full")).toBeNull();
    expect(addSibling(root, "k0")).toBeNull();
    expect(moveNode(root, "other", "full")).toBeNull();
    // reordering inside a full node is still a move to the same parent
    expect(moveNode(root, "k0", "full", 3)).not.toBeNull();
    root = addChild(root, "r")!.root;
    expect(hasRoom(root, "r")).toBe(true);
  });

  it("counts what deleting a branch takes, sub-maps aside (D79)", () => {
    const root = tree();
    expect(countDescendants(root)).toBe(5);
    expect(countDescendants(findNode(root, "p")!)).toBe(0);
    expect(hasGrandchildren(root)).toBe(true);
    expect(hasGrandchildren(findNode(root, "b")!)).toBe(false);
    expect(hasGrandchildren(findNode(root, "p")!)).toBe(false);
    // a sub-map child brings no grandchildren of this file
    expect(hasGrandchildren(t("x", [{ id: "q", subMap: { folder: "S", visible: true } }]))).toBe(false);
  });

  it("uncollapses a node that gets a child", () => {
    const root = updateTopic(tree(), "b", { collapsed: true });
    expect((findNode(addChild(root, "b")!.root, "b") as TopicNode).collapsed).toBe(false);
  });

  it("removes nodes but never the root", () => {
    expect(findNode(removeNode(tree(), "b"), "d")).toBeNull();
    expect(() => removeNode(tree(), "a")).toThrow();
  });

  it("reparents and refuses loops", () => {
    const moved = moveNode(tree(), "d", "c");
    expect(moved && findParent(moved, "d")?.id).toBe("c");
    expect(moveNode(tree(), "b", "d")).toBeNull();
    expect(moveNode(tree(), "b", "b")).toBeNull();
    expect(moveNode(tree(), "a", "c")).toBeNull();
    expect(moveNode(tree(), "c", "p")).toBeNull();
    expect(moveNode(tree(), "zz", "c")).toBeNull();
  });

  it("reorders siblings within bounds", () => {
    const next = reorder(tree(), "c", -1);
    expect(next?.children.map((n) => n.id)).toEqual(["c", "b", "p"]);
    expect(reorder(tree(), "b", -1)).toBeNull();
    expect(reorder(tree(), "a", 1)).toBeNull();
  });

  it("keeps the root a topic", () => {
    expect(() => updatePointer(tree(), "a", {})).not.toThrow();
  });
});

describe("walk", () => {
  it.each([
    ["pre", ["a", "b", "d", "e", "c"]],
    ["in", ["d", "b", "e", "a", "c"]],
    ["post", ["d", "e", "b", "c", "a"]],
  ] as const)("%s-order skips sub-map nodes", (order, ids) => {
    expect(walk(tree(), order).map((n) => n.id)).toEqual(ids);
  });
});
