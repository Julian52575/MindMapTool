import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoA11yViolations } from "../test/axe";
import { mindMap, record, renderApp, topic } from "../test/harness";

const photosynthesis = () =>
  record(
    "Photo",
    mindMap(
      topic("r", "Photosynthesis", [
        topic("a", "Light", [topic("a1", "Photons")]),
        topic("b", "Dark", [], { note: "Calvin" }),
        { id: "p", subMap: { folder: "Calvin", visible: true } },
      ]),
    ),
  );
const calvin = () => record("Calvin", mindMap(topic("c", "Calvin cycle", [topic("c1", "Fixation")])));

const open = { openTabs: ["Photo"], activeTab: "Photo" };

describe("Mind mapping page", () => {
  it("creates a map from the empty state", async () => {
    const user = userEvent.setup();
    const { app } = await renderApp();
    await user.click(screen.getAllByRole("button", { name: "New map" })[1]);
    const dialog = screen.getByRole("dialog", { name: "New map" });
    await expectNoA11yViolations();
    await user.type(within(dialog).getByLabelText("Name"), "Biology");
    await user.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(await screen.findByRole("application", { name: "Mind map Biology" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Biology" })).toHaveAttribute("aria-current", "true");
    expect(app.store.getState().settings.activeTab).toBe("Biology");
  });

  it("draws the map with its sub-map and edits the selected node", async () => {
    const user = userEvent.setup();
    const { app } = await renderApp({ records: [photosynthesis(), calvin()], settings: open });
    const canvas = screen.getByRole("application");
    expect(within(canvas).getByText("Calvin cycle", { selector: "text" })).toBeInTheDocument();
    expect(within(canvas).getByText("Fixation", { selector: "text" })).toBeInTheDocument();
    await expectNoA11yViolations();

    // the panel's title box edits live, one undo step per field visit
    const title = screen.getByLabelText("Title");
    expect(title).toHaveValue("Photosynthesis");
    await user.clear(title);
    await user.type(title, "Plants");
    expect(app.store.getState().maps.Photo.map).toMatchObject({ name: "Plants", root: { title: "Plants" } });
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(app.store.getState().maps.Photo.map.root.title).toBe("Photosynthesis");

    // the title field on the node itself (D76): Enter saves as one step and returns to the map
    fireEvent.doubleClick(within(canvas).getByText("Photosynthesis", { selector: "text" }));
    const inline = screen.getByLabelText("Node title");
    expect(inline).toHaveFocus();
    expect(inline).toHaveValue("Photosynthesis");
    await expectNoA11yViolations();
    await user.keyboard("Light{Enter}");
    expect(screen.queryByLabelText("Node title")).not.toBeInTheDocument();
    expect(canvas).toHaveFocus();
    expect(app.store.getState().maps.Photo.map).toMatchObject({ name: "Light", root: { title: "Light" } });
    expect(screen.getByLabelText("Title")).toHaveValue("Light");
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(app.store.getState().maps.Photo.map.root.title).toBe("Photosynthesis");
    // Escape cancels; leaving the field keeps the text
    fireEvent.doubleClick(within(canvas).getByText("Photosynthesis", { selector: "text" }));
    await user.keyboard("Gone{Escape}");
    expect(app.store.getState().maps.Photo.map.root.title).toBe("Photosynthesis");
    fireEvent.doubleClick(within(canvas).getByText("Photosynthesis", { selector: "text" }));
    await user.keyboard("Kept");
    await user.click(screen.getByLabelText("Note (Markdown)"));
    expect(app.store.getState().maps.Photo.map.root.title).toBe("Kept");
  });

  it("adds, moves and deletes nodes from the panel", async () => {
    const user = userEvent.setup();
    const { app } = await renderApp({ records: [photosynthesis(), calvin()], settings: open });
    await user.click(screen.getByRole("button", { name: "Add child" }));
    const root = () => app.store.getState().maps.Photo.map.root;
    expect(root().children).toHaveLength(4);
    expect(screen.getByLabelText("Node title")).toHaveFocus();
    await user.keyboard("New{Enter}");
    await user.click(screen.getByRole("button", { name: "Move back" }));
    expect(root().children.map((c) => c.id).indexOf(root().children.find((c) => "title" in c && c.title === "New")!.id)).toBe(2);
    await user.click(screen.getByRole("button", { name: "Add sibling" }));
    expect(root().children).toHaveLength(5);
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Delete node" }));
    expect(root().children).toHaveLength(4);
    expect(screen.getByLabelText("Title")).toHaveValue("Photosynthesis");
  });

  it("edits a sub-map's own file through its node, and toggles it", async () => {
    const user = userEvent.setup();
    const { app } = await renderApp({ records: [photosynthesis(), calvin()], settings: open });
    act(() => app.select({ kind: "node", key: "Photo/p" }));
    expect(screen.getByRole("heading", { name: "Sub-map “Calvin”" })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Title"), "!");
    expect(app.store.getState().maps.Calvin.map.root.title).toBe("Calvin cycle!");
    expect(app.store.getState().dirty).toContain("Calvin");
    await user.click(screen.getByLabelText("Show the sub-map here"));
    expect(screen.queryByText("Fixation")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Detach sub-map" }));
    expect(app.store.getState().maps.Photo.map.root.children).toHaveLength(2);
    await expectNoA11yViolations();
  });

  it("navigates links with the arrow keys and edits with shortcuts (D28)", async () => {
    const { app } = await renderApp({ records: [photosynthesis(), calvin()], settings: open });
    const canvas = screen.getByRole("application");
    canvas.focus();
    fireEvent.keyDown(canvas, { key: "ArrowRight" });
    const sel = app.store.getState().selection;
    expect(sel?.kind).toBe("link");
    expect(screen.getByText(/^Link from Photosynthesis to/)).toBeInTheDocument();
    fireEvent.keyDown(canvas, { key: "ArrowRight" });
    expect(app.store.getState().selection?.kind).toBe("node");
    fireEvent.keyDown(canvas, { key: "Insert" });
    expect(screen.getByLabelText("Title")).toHaveValue("");
    fireEvent.keyDown(canvas, { key: "Delete" });
    fireEvent.keyDown(canvas, { key: "z", ctrlKey: true });
    fireEvent.keyDown(canvas, { key: "y", ctrlKey: true });
    fireEvent.keyDown(canvas, { key: "Escape" });
    fireEvent.keyDown(canvas, { key: "PageUp" });
    fireEvent.keyDown(canvas, { key: "PageDown" });
    fireEvent.keyDown(canvas, { key: "Home" });
    act(() => app.select({ kind: "node", key: "Photo/a" }));
    fireEvent.keyDown(canvas, { key: " ", shiftKey: true });
    expect(within(canvas).queryByText("Photons", { selector: "text" })).not.toBeInTheDocument();
    expect(within(canvas).getByText("1\uFE0F\u20E3")).toBeInTheDocument();
    fireEvent.keyDown(canvas, { key: "Enter", shiftKey: true });
    expect(app.store.getState().maps.Photo.map.root.children).toHaveLength(4);
    fireEvent.keyDown(screen.getByLabelText("Node title"), { key: "Escape" });
    // Space edits the title in place
    fireEvent.keyDown(canvas, { key: " " });
    expect(screen.getByLabelText("Node title")).toHaveFocus();
    // Enter adds a child, unfolding its parent
    fireEvent.keyDown(screen.getByLabelText("Node title"), { key: "Escape" });
    act(() => app.select({ kind: "node", key: "Photo/a" }));
    fireEvent.keyDown(canvas, { key: "Enter" });
    const a = app.store.getState().maps.Photo.map.root.children.find((n) => n.id === "a") as { children: unknown[]; collapsed: boolean };
    expect(a.children).toHaveLength(2);
    expect(a.collapsed).toBe(false);
    expect(screen.getByLabelText("Node title")).toHaveFocus();
  });

  it("selects by click and reparents by drag", async () => {
    const { app } = await renderApp({ records: [photosynthesis(), calvin()], settings: open });
    const canvas = screen.getByRole("application");
    const node = (text: string) => within(canvas).getByText(text, { selector: "text" }).closest("[data-key]") as Element;
    fireEvent.pointerDown(node("Dark"), { button: 0, pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerUp(node("Dark"), { pointerId: 1, clientX: 10, clientY: 10 });
    expect(app.store.getState().selection).toEqual({ kind: "node", key: "Photo/b" });

    document.elementFromPoint = () => node("Photons");
    fireEvent.pointerDown(node("Dark"), { button: 0, pointerId: 2, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(canvas, { pointerId: 2, clientX: 60, clientY: 60 });
    fireEvent.pointerUp(canvas, { pointerId: 2, clientX: 60, clientY: 60 });
    const light = app.store.getState().maps.Photo.map.root.children[0];
    expect("children" in light && light.children[0].id === "a1" && "children" in light.children[0] && light.children[0].children[0].id).toBe("b");

    // into another map: refused
    document.elementFromPoint = () => node("Fixation");
    fireEvent.pointerDown(node("Light"), { button: 0, pointerId: 3, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(canvas, { pointerId: 3, clientX: 90, clientY: 90 });
    fireEvent.pointerUp(canvas, { pointerId: 3, clientX: 90, clientY: 90 });
    expect(app.store.getState().message).toMatch(/not possible/);

    // background drag pans
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 4, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(canvas, { pointerId: 4, clientX: 50, clientY: 0 });
    fireEvent.pointerUp(canvas, { pointerId: 4, clientX: 50, clientY: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    const focus = screen.getByRole("button", { name: "Focus" });
    fireEvent.click(focus);
    expect(focus).toHaveAttribute("aria-pressed", "true");
    expect(app.store.getState().settings.focusMode).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Fit" }));
    expect(focus).toHaveAttribute("aria-pressed", "false");
    fireEvent.wheel(canvas, { deltaY: 100 });
  });

  it("marks a missing sub-map", async () => {
    await renderApp({ records: [photosynthesis()], settings: open });
    expect(within(screen.getByRole("application")).getByText(/Calvin ⚠️/)).toBeInTheDocument();
  });

  it("switches and closes tabs", async () => {
    const user = userEvent.setup();
    const { app } = await renderApp({ records: [photosynthesis(), calvin()], settings: { openTabs: ["Photo", "Calvin"], activeTab: "Photo" } });
    await user.click(screen.getByRole("button", { name: "Calvin" }));
    expect(app.store.getState().settings.activeTab).toBe("Calvin");
    await user.click(screen.getByRole("button", { name: "Close Calvin" }));
    expect(app.store.getState().settings).toMatchObject({ openTabs: ["Photo"], activeTab: "Photo" });
  });

  it("links an existing map as a sub-map from the panel", async () => {
    const user = userEvent.setup();
    const { app } = await renderApp({ records: [record("A", mindMap(topic("a", "A"))), calvin()], settings: { openTabs: ["A"], activeTab: "A" } });
    await user.selectOptions(screen.getByLabelText("Link an existing map as a sub-map"), "Calvin");
    await user.click(screen.getByRole("button", { name: "Link" }));
    expect(app.store.getState().maps.A.map.root.children[0]).toMatchObject({ subMap: { folder: "Calvin" } });
  });

  it("previews a note as Markdown", async () => {
    const user = userEvent.setup();
    const { app } = await renderApp({ records: [photosynthesis(), calvin()], settings: open });
    act(() => app.select({ kind: "node", key: "Photo/b" }));
    await user.click(screen.getByRole("button", { name: "Preview" }));
    expect(screen.getByText("Calvin", { selector: ".markdown p" })).toBeInTheDocument();
  });
});

describe("Mind mapping page additions", () => {
  it("adds a node from a + bubble and puts the cursor in its title", async () => {
    const { app } = await renderApp({ records: [record("M", mindMap(topic("r", "Root", [topic("a", "A"), topic("b", "B")])))], settings: { openTabs: ["M"], activeTab: "M" } });
    const root = within(screen.getByRole("application")).getByText("Root", { selector: "text" }).closest("[data-key]") as Element;
    // one bubble per node, in the widest gap: A is above and B below, so it sits on the left, after B
    expect(root.querySelectorAll("[data-plus]")).toHaveLength(1);
    const bubble = root.querySelector("[data-plus]")!;
    fireEvent.pointerDown(bubble, { button: 0, pointerId: 1 });
    fireEvent.click(bubble);
    expect(app.store.getState().maps.M.map.root.children.map((c) => c.id).slice(0, 2)).toEqual(["a", "b"]);
    expect(app.store.getState().maps.M.map.root.children).toHaveLength(3);
    await vi.waitFor(() => expect(screen.getByLabelText("Node title")).toHaveFocus());
    expect(screen.getByLabelText("Node title")).toHaveValue("");
  });

  it("offers no bubble on a full node, and says why when adding anyway (D77)", async () => {
    const kids = Array.from({ length: 8 }, (_, i) => topic(`k${i}`, `K${i}`));
    const { app } = await renderApp({ records: [record("M", mindMap(topic("r", "Root", kids)))], settings: { openTabs: ["M"], activeTab: "M" } });
    const canvas = screen.getByRole("application");
    const root = within(canvas).getByText("Root", { selector: "text" }).closest("[data-key]") as Element;
    expect(root.querySelector("[data-plus]")).toBeNull();
    expect(screen.getByRole("button", { name: "Add child" })).toBeDisabled();
    expect(screen.getByText("A node has at most 8 children.")).toBeInTheDocument();
    fireEvent.keyDown(canvas, { key: "Insert" });
    expect(app.store.getState().maps.M.map.root.children).toHaveLength(8);
    act(() => app.select({ kind: "node", key: "M/k0" }));
    expect(screen.getByRole("button", { name: "Add sibling" })).toBeDisabled();
    fireEvent.keyDown(canvas, { key: "Enter", shiftKey: true });
    expect(app.store.getState().maps.M.map.root.children).toHaveLength(8);
    expect(app.store.getState().message).toBe("A node has at most 8 children.");
  });

  it("resizes the node panel by its edge and keeps the width", async () => {
    const { app } = await renderApp({ records: [record("M", mindMap(topic("r", "Root")))], settings: { openTabs: ["M"], activeTab: "M" } });
    const handle = screen.getByRole("separator", { name: "Resize the node panel" });
    expect(handle).toHaveAttribute("aria-valuenow", "340");
    fireEvent.keyDown(handle, { key: "ArrowLeft" });
    expect(app.store.getState().settings.panelWidth).toBe(356);
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 500 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 400 });
    expect(handle).toHaveAttribute("aria-valuenow", "456");
    fireEvent.pointerUp(handle, { pointerId: 1, clientX: 400 });
    expect(app.store.getState().settings.panelWidth).toBe(456);
    fireEvent.keyDown(handle, { key: "Home" });
    expect(app.store.getState().settings.panelWidth).toBe(240);
  });

  it("resizes the stacked node panel by its top edge and keeps the height", async () => {
    const { app } = await renderApp({ records: [record("M", mindMap(topic("r", "Root")))], settings: { openTabs: ["M"], activeTab: "M" } });
    const handle = screen.getByRole("separator", { name: "Resize the node panel height" });
    const start = Math.round(window.innerHeight * 0.3);
    expect(handle).toHaveAttribute("aria-valuenow", String(start));
    fireEvent.keyDown(handle, { key: "ArrowUp" });
    expect(app.store.getState().settings.panelHeight).toBe(start + 16);
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientY: 500 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 550 });
    fireEvent.pointerUp(handle, { pointerId: 1, clientY: 550 });
    expect(app.store.getState().settings.panelHeight).toBe(start - 34);
    fireEvent.keyDown(handle, { key: "Home" });
    expect(app.store.getState().settings.panelHeight).toBe(80);
  });

  it("cycles the node panel through visible, half and hidden with Enter", async () => {
    const { app } = await renderApp({ records: [record("M", mindMap(topic("r", "Root")))], settings: { openTabs: ["M"], activeTab: "M" } });
    const handle = screen.getByRole("separator", { name: "Resize the node panel" });
    const widths = [170, 0, 340].map(() => {
      fireEvent.keyDown(handle, { key: "Enter" });
      return app.store.getState().settings.panelWidth;
    });
    expect(widths).toEqual([170, 0, 340]);
  });

  it("gives the main node a colour of its own, never inherited", async () => {
    const user = userEvent.setup();
    const { app } = await renderApp({ records: [record("M", mindMap(topic("r", "Root", [topic("a", "A")])))], settings: { openTabs: ["M"], activeTab: "M" } });
    // a map made before root colours: "None" until one is picked
    const colour = () => screen.getByLabelText("Colour") as HTMLSelectElement;
    expect([...colour().options].map((o) => o.text)).not.toContain("Inherit from parent");
    expect(colour().options[0].text).toBe("None");
    await user.selectOptions(colour(), "blue");
    expect([...colour().options].map((o) => o.text)).not.toContain("None");
    act(() => app.select({ kind: "node", key: "M/a" }));
    expect(colour().options[0].text).toBe("Inherit from parent");

    await app.newMap("Fresh");
    expect(app.store.getState().maps.Fresh.map.root.colour).toMatch(/^(red|orange|yellow|green|teal|blue|purple|pink|gray)$/);
  });
});

describe("keyboard only (D73)", () => {
  const setup = () => renderApp({ records: [record("M", mindMap(topic("r", "Root", [topic("a", "A")])))], settings: { openTabs: ["M"], activeTab: "M" } });
  const rootChildren = (app: Awaited<ReturnType<typeof setup>>["app"]) => app.store.getState().maps.M.map.root.children;

  it("typing on a selected node replaces its title, as one undo step", async () => {
    const user = userEvent.setup();
    const { app } = await setup();
    act(() => app.select({ kind: "node", key: "M/a" }));
    screen.getByRole("application").focus();
    await user.keyboard("N");
    const title = screen.getByLabelText("Node title");
    expect(title).toHaveFocus();
    expect(title).toHaveValue("N");
    await user.keyboard("ew{Enter}");
    expect(rootChildren(app)[0]).toMatchObject({ title: "New" });
    act(() => app.undo());
    expect(rootChildren(app)[0]).toMatchObject({ title: "A" });
  });

  it("renames the map when typing on the main node; keys with modifiers do not type", async () => {
    const user = userEvent.setup();
    const { app } = await setup();
    const canvas = screen.getByRole("application");
    canvas.focus();
    fireEvent.keyDown(canvas, { key: "x", altKey: true });
    expect(screen.queryByLabelText("Node title")).not.toBeInTheDocument();
    await user.keyboard("Z{Enter}");
    expect(app.store.getState().maps.M.map.name).toBe("Z");
  });

  it("arrows reach a + bubble, Enter adds there and Escape steps back", async () => {
    const user = userEvent.setup();
    const { app } = await setup();
    const canvas = screen.getByRole("application");
    canvas.focus();
    // A sits above the root, so ArrowDown lands on the bubble below
    await user.keyboard("{ArrowDown}");
    expect(app.store.getState().selection).toEqual({ kind: "plus", key: "M/r" });
    expect(screen.getByText("Add a child to Root: press Enter")).toBeInTheDocument();
    expect(canvas.querySelectorAll(".plus.active")).toHaveLength(1);
    await user.keyboard("{Escape}");
    expect(app.store.getState().selection).toEqual({ kind: "node", key: "M/r" });
    await user.keyboard("{ArrowDown}");
    // letters do nothing on a bubble
    await user.keyboard("q");
    expect(rootChildren(app)).toHaveLength(1);
    await user.keyboard("{Enter}");
    expect(rootChildren(app)).toHaveLength(2);
    await vi.waitFor(() => expect(screen.getByLabelText("Node title")).toHaveFocus());
    // the new node is selected; its bubble points away from the root, downward: Space gives it a child
    canvas.focus();
    await user.keyboard("{ArrowDown}");
    await user.keyboard(" ");
    const added = rootChildren(app).find((n) => n.id !== "a") as { children: unknown[] };
    expect(added.children).toHaveLength(1);
  });
});

describe("full screen (D74)", () => {
  afterEach(() => {
    Reflect.deleteProperty(document, "fullscreenEnabled");
    Reflect.deleteProperty(document, "fullscreenElement");
  });

  it("is offered only where the browser allows it, and toggles", async () => {
    const user = userEvent.setup();
    let element: Element | null = null;
    Object.defineProperty(document, "fullscreenEnabled", { configurable: true, value: true });
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => element });
    const request = vi.fn(async () => {
      element = document.documentElement;
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    const exit = vi.fn(async () => {
      element = null;
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    document.documentElement.requestFullscreen = request;
    document.exitFullscreen = exit;
    await renderApp({ records: [record("M", mindMap(topic("r", "Root")))], settings: { openTabs: ["M"], activeTab: "M" } });
    const button = screen.getByRole("button", { name: "Full screen" });
    expect(button).toHaveAttribute("aria-pressed", "false");
    await user.click(button);
    expect(request).toHaveBeenCalled();
    await vi.waitFor(() => expect(button).toHaveAttribute("aria-pressed", "true"));
    await user.click(button);
    expect(exit).toHaveBeenCalled();
    await vi.waitFor(() => expect(button).toHaveAttribute("aria-pressed", "false"));
  });

  it("is absent without the Fullscreen API", async () => {
    await renderApp({ records: [record("M", mindMap(topic("r", "Root")))], settings: { openTabs: ["M"], activeTab: "M" } });
    expect(screen.queryByRole("button", { name: "Full screen" })).not.toBeInTheDocument();
  });
});

describe("deleting a branch (D79)", () => {
  const setup = () =>
    renderApp({
      records: [record("M", mindMap(topic("r", "Root", [topic("a", "A", [topic("b", "B", [topic("c", "C")])]), topic("l", "Leafy", [topic("x", "X")])])))],
      settings: { openTabs: ["M"], activeTab: "M" },
    });
  const ids = (app: Awaited<ReturnType<typeof setup>>["app"]) => app.store.getState().maps.M.map.root.children.map((n) => n.id);

  it("asks before deleting a node with grandchildren, from the keyboard and the panel", async () => {
    const user = userEvent.setup();
    const { app } = await setup();
    const canvas = screen.getByRole("application");
    act(() => app.select({ kind: "node", key: "M/a" }));
    canvas.focus();
    await user.keyboard("{Delete}");
    const dialog = await screen.findByRole("dialog", { name: "Delete this branch?" });
    expect(dialog).toHaveTextContent("“A” and the 2 nodes below it will be deleted.");
    await expectNoA11yViolations();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(ids(app)).toEqual(["a", "l"]);

    await user.click(screen.getByRole("button", { name: "Delete node" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete branch" }));
    await vi.waitFor(() => expect(ids(app)).toEqual(["l"]));
    expect(app.store.getState().selection).toEqual({ kind: "node", key: "M/r" });
    act(() => app.undo());
    expect(ids(app)).toEqual(["a", "l"]);
  });

  it("deletes a node with children only, or a leaf, at once", async () => {
    const user = userEvent.setup();
    const { app } = await setup();
    act(() => app.select({ kind: "node", key: "M/l" }));
    await user.click(screen.getByRole("button", { name: "Delete node" }));
    await vi.waitFor(() => expect(ids(app)).toEqual(["a"]));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
