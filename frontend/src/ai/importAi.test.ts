import { emptyTopic } from "../model/tree";
import type { MindMap } from "../model/types";
import { checkAiResult, extractJson, feedbackMessage } from "./importAi";

const current: MindMap = {
  schema: 1,
  version: 7,
  updatedAt: "2026-01-01T00:00:00.000Z",
  name: "M",
  language: "en",
  root: {
    ...emptyTopic("r", "Root"),
    children: [emptyTopic("a", "A"), { id: "p", subMap: { folder: "S", visible: false } }],
  },
};

const reply = (root: unknown) => `Here you go:\n\n\`\`\`json\n${JSON.stringify({ schema: 1, name: "M2", language: "fr", root })}\n\`\`\`\nEnjoy.`;

describe("extractJson", () => {
  it("finds fenced or bare JSON", () => {
    expect(extractJson("```json\n{\"a\":1}\n```")).toBe('{"a":1}');
    expect(extractJson("text {\"a\":{}} more")).toBe('{"a":{}}');
    expect(extractJson("nothing")).toBe("nothing");
  });
});

describe("checkAiResult", () => {
  it("accepts a valid reply, assigns ids to new nodes and keeps the save counter", () => {
    const r = checkAiResult(
      reply({ id: "r", title: "Root", children: [{ id: "a", title: "A+" }, { title: "New" }, { id: "p", subMap: { folder: "S", visible: false } }] }),
      current,
    );
    if (!r.ok) throw new Error(r.feedback);
    expect(r.map).toMatchObject({ version: 7, updatedAt: current.updatedAt, name: "M2", language: "fr" });
    expect(r.diff.changed.map((c) => c.label)).toEqual(["A+"]);
    expect(r.diff.added.map((c) => c.label)).toEqual(["New"]);
    expect(r.diff.removed).toEqual([]);
  });

  it("replaces ids the AI made up and keeps the root's id", () => {
    const r = checkAiResult(reply({ id: "made-up", title: "Root", children: [{ id: "zz", title: "X" }, { id: "p", subMap: { folder: "S" } }] }), current);
    if (!r.ok) throw new Error(r.feedback);
    expect(r.map.root.id).toBe("r");
    expect(r.map.root.children[0].id).not.toBe("zz");
    expect(r.diff.removed.map((d) => d.id)).toEqual(["a"]);
  });

  it("returns a message for the AI on schema errors", () => {
    const r = checkAiResult("```json\n{\"root\": {\"note\": 1}}\n```", current);
    expect(r).toEqual({ ok: false, feedback: expect.stringContaining("- root.title must be a string") });
  });

  it("refuses changed sub-map nodes", () => {
    const r = checkAiResult(reply({ id: "r", title: "Root", children: [{ id: "p", subMap: { folder: "Other" } }] }), current);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.feedback).toMatch(/Sub-map nodes/);
  });

  it("formats feedback as a list", () => {
    expect(feedbackMessage(["a", "b"]).split("\n").slice(-2)).toEqual(["- a", "- b"]);
  });
});
