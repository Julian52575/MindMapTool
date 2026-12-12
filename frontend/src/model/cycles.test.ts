import { wouldCycle } from "./cycles";
import { emptyTopic } from "./tree";
import type { MindMap, TopicNode } from "./types";

function map(name: string, root: TopicNode): MindMap {
  return { schema: 1, version: 0, updatedAt: "", name, language: "en", root };
}

describe("wouldCycle", () => {
  const withSub = (name: string, sub: string) =>
    map(name, { ...emptyTopic(name), children: [{ id: "p", subMap: { folder: sub, visible: true } }] });
  const maps: Record<string, MindMap> = { A: withSub("A", "B"), B: withSub("B", "C"), C: map("C", emptyTopic("c")) };
  const lookup = (f: string) => maps[f] ?? null;

  it("refuses links that close a loop", () => {
    expect(wouldCycle("A", "A", lookup)).toBe(true);
    expect(wouldCycle("C", "A", lookup)).toBe(true);
    expect(wouldCycle("A", "C", lookup)).toBe(false);
    expect(wouldCycle("A", "missing", lookup)).toBe(false);
  });

  it("terminates on an existing loop", () => {
    const loop: Record<string, MindMap> = { X: withSub("X", "Y"), Y: withSub("Y", "X") };
    expect(wouldCycle("Z", "X", (f) => loop[f] ?? null)).toBe(false);
  });
});
