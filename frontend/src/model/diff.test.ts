import { diffMaps, isEmptyDiff, nodeLabel } from "./diff";
import { emptyTopic } from "./tree";
import type { TopicNode } from "./types";

describe("diffMaps", () => {
  it("lists added, changed and removed nodes by id", () => {
    const before: TopicNode = {
      ...emptyTopic("r", "Root"),
      children: [emptyTopic("a", "A"), emptyTopic("b", "B"), { id: "p", subMap: { folder: "S", visible: false } }],
    };
    const after: TopicNode = {
      ...emptyTopic("r", "Root"),
      children: [{ ...emptyTopic("a", "A2") }, emptyTopic("c", ""), { id: "p", subMap: { folder: "S", visible: true } }],
    };
    expect(diffMaps(before, after)).toEqual({
      added: [{ id: "c", label: "(untitled)" }],
      changed: [
        { id: "a", label: "A2" },
        { id: "p", label: "🔗 S" },
      ],
      removed: [{ id: "b", label: "B" }],
    });
    expect(isEmptyDiff(diffMaps(before, before))).toBe(true);
    expect(nodeLabel(emptyTopic("x", "X"))).toBe("X");
  });

  it("counts a move as a change", () => {
    const before: TopicNode = { ...emptyTopic("r"), children: [{ ...emptyTopic("a"), children: [emptyTopic("x")] }, emptyTopic("b")] };
    const after: TopicNode = { ...emptyTopic("r"), children: [emptyTopic("a"), { ...emptyTopic("b"), children: [emptyTopic("x")] }] };
    expect(diffMaps(before, after).changed.map((c) => c.id)).toEqual(["x"]);
  });
});

describe("diffMaps ordering", () => {
  it("does not flag siblings shifted by an insertion, but flags a reorder", () => {
    const before: TopicNode = { ...emptyTopic("r"), children: [emptyTopic("a"), emptyTopic("b")] };
    const inserted: TopicNode = { ...emptyTopic("r"), children: [emptyTopic("x"), emptyTopic("a"), emptyTopic("b")] };
    expect(diffMaps(before, inserted).changed).toEqual([]);
    const swapped: TopicNode = { ...emptyTopic("r"), children: [emptyTopic("b"), emptyTopic("a")] };
    expect(diffMaps(before, swapped).changed.map((c) => c.id)).toEqual(["r"]);
  });
});
