import { act, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { TopicNode } from "../model/types";
import { mindMap, record, renderApp, topic } from "../test/harness";

const setup = () =>
  renderApp({
    records: [record("M", mindMap(topic("r", "Root", [topic("a", "A", [topic("a1", "A1")])])))],
    settings: { openTabs: ["M"], activeTab: "M" },
  });

const node = (app: Awaited<ReturnType<typeof setup>>["app"], id: string) => {
  const find = (n: TopicNode): TopicNode | undefined => (n.id === id ? n : n.children.map((c) => find(c as TopicNode)).find(Boolean));
  return find(app.store.getState().maps.M.map.root) as TopicNode;
};

describe("NodePanel", () => {
  it("edits icon, colour, tags, folding and note", async () => {
    const user = userEvent.setup();
    const { app } = await setup();
    act(() => app.select({ kind: "node", key: "M/a" }));
    await user.click(screen.getByRole("button", { name: "Icon: No icon" }));
    await user.click(screen.getByRole("button", { name: "Plant" }));
    await user.selectOptions(screen.getByLabelText("Colour"), "teal");
    await user.type(screen.getByLabelText("Tags"), "x{Enter}y,");
    await user.click(screen.getByLabelText("Folded (hide children)"));
    await user.type(screen.getByLabelText("Note (Markdown)"), "Hello");
    expect(node(app, "a")).toMatchObject({ icon: "🌱", colour: "teal", tags: ["x", "y"], collapsed: true, note: "Hello" });
    await user.selectOptions(screen.getByLabelText("Colour"), "");
    await user.click(screen.getByRole("button", { name: "Icon: Plant" }));
    await user.click(screen.getByRole("button", { name: "No icon" }));
    expect(node(app, "a")).not.toHaveProperty("colour");
    expect(node(app, "a")).not.toHaveProperty("icon");
    await user.click(screen.getByRole("button", { name: "Move forward" }));
  });

  it("turns a pasted image into WebP in images/ and links it from the note (D11, D13)", async () => {
    vi.stubGlobal("createImageBitmap", async () => ({ width: 1, height: 1, close: () => {} }));
    const toBlob = vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) => cb(new Blob(["w"], { type: "image/webp" })));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: () => {} } as unknown as CanvasRenderingContext2D);
    try {
      const { app } = await setup();
      const png = new File(["p"], "leaf.png", { type: "image/png" });
      fireEvent.paste(screen.getByLabelText("Note (Markdown)"), { clipboardData: { files: [png] } });
      await vi.waitFor(() => expect(node(app, "r").note).toMatch(/^!\[leaf\.png\]\(images\/[a-z0-9]+\.webp\)\n$/));
      const name = /images\/(\S+)\)/.exec(node(app, "r").note)![1];
      expect(app.store.getState().maps.M.images[name].type).toBe("image/webp");
      expect(toBlob).toHaveBeenCalledWith(expect.any(Function), "image/webp", expect.any(Number));
      // text pastes are left to the browser
      fireEvent.paste(screen.getByLabelText("Note (Markdown)"), { clipboardData: { files: [] } });
    } finally {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    }
  });

  it("shows nothing to edit without a selection, and folds with Space only when there are children", async () => {
    const { app } = await setup();
    act(() => app.select(null));
    expect(screen.getByText("Select a node to edit it.")).toBeInTheDocument();
    act(() => app.select({ kind: "node", key: "M/a1" }));
    fireEvent.keyDown(screen.getByRole("application"), { key: " " });
    expect(node(app, "a1").collapsed).toBe(false);
  });

  it("keeps the note editor height across nodes and the preview", async () => {
    const user = userEvent.setup();
    const { app } = await setup();
    act(() => app.select({ kind: "node", key: "M/a" }));
    const note = screen.getByLabelText("Note (Markdown)");
    note.getBoundingClientRect = () => ({ height: 240 }) as DOMRect;
    fireEvent.pointerUp(note);
    expect(app.store.getState().settings.noteHeight).toBe(240);
    act(() => app.select({ kind: "node", key: "M/a1" }));
    expect(screen.getByLabelText("Note (Markdown)")).toHaveStyle({ height: "240px" });
    await user.click(screen.getByRole("button", { name: "Preview" }));
    expect(document.querySelector(".note-preview")).toHaveStyle({ height: "240px" });
  });

  it("saves the note editor height when the resize grip fires no pointerup", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let notify = () => {};
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(cb: () => void) {
          notify = cb;
        }
        observe() {}
        disconnect() {}
      },
    );
    try {
      const { app } = await setup();
      act(() => app.select({ kind: "node", key: "M/a" }));
      const note = screen.getByLabelText("Note (Markdown)");
      note.getBoundingClientRect = () => ({ height: 310 }) as DOMRect;
      act(() => {
        notify();
        vi.advanceTimersByTime(250);
      });
      expect(app.store.getState().settings.noteHeight).toBe(310);
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});
