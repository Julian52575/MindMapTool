import { emptyTopic } from "./tree";
import type { MindMap } from "./types";
import { emptyHistory, HISTORY_LIMIT, record, recordOrMerge, redo, undo } from "./history";

describe("history", () => {
  const entry = (label: string) => ({ label, changes: [] });

  it("undoes and redoes in order, and a new action clears redo", () => {
    let h = record(record(emptyHistory(), entry("1")), entry("2"));
    const u = undo(h);
    expect(u?.entry.label).toBe("2");
    h = u!.history;
    expect(redo(h)?.entry.label).toBe("2");
    h = record(h, entry("3"));
    expect(h.future).toEqual([]);
    expect(undo(emptyHistory())).toBeNull();
    expect(redo(emptyHistory())).toBeNull();
  });

  it("is capped", () => {
    let h = emptyHistory();
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) h = record(h, entry(String(i)));
    expect(h.past).toHaveLength(HISTORY_LIMIT);
    expect(h.past[0].label).toBe("5");
  });
});

describe("recordOrMerge", () => {
  const m = (title: string): MindMap => ({ schema: 1, version: 0, updatedAt: "", name: "", language: "en", root: emptyTopic("r", title) });
  it("merges typing in one field into one step, keeping the first before", () => {
    let h = recordOrMerge(emptyHistory(), { label: "t", coalesce: "title r", changes: [{ folder: "M", before: m(""), after: m("a") }] });
    h = recordOrMerge(h, { label: "t", coalesce: "title r", changes: [{ folder: "M", before: m("a"), after: m("ab") }, { folder: "S", before: m("x"), after: m("y") }] });
    expect(h.past).toHaveLength(1);
    expect(h.past[0].changes.map((c) => [c.folder, c.before.root.title, c.after.root.title])).toEqual([["M", "", "ab"], ["S", "x", "y"]]);
    h = recordOrMerge(h, { label: "n", coalesce: "note r", changes: [] });
    h = recordOrMerge(h, { label: "plain", changes: [] });
    expect(h.past).toHaveLength(3);
  });
});
