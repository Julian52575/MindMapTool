import { collectIds, newId } from "./ids";
import { emptyTopic } from "./tree";

describe("ids", () => {
  it("never reuses a taken id", () => {
    const taken = collectIds({ ...emptyTopic("a"), children: [emptyTopic("b"), { id: "p", subMap: { folder: "S", visible: false } }] });
    expect([...taken]).toEqual(["a", "b", "p"]);
    const id = newId(taken);
    expect(taken.has(id)).toBe(true);
    expect(["a", "b", "p"]).not.toContain(id);
  });
});
