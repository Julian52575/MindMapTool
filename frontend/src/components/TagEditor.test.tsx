import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import type { TopicNode } from "../model/types";
import { expectNoA11yViolations } from "../test/axe";
import { mindMap, record, renderApp, topic } from "../test/harness";
import { TagEditor } from "./TagEditor";

function Harness({ initial, suggestions = [] }: { initial: string[]; suggestions?: string[] }) {
  const [tags, setTags] = useState(initial);
  return (
    <main>
      <TagEditor tags={tags} suggestions={suggestions} onChange={setTags} />
      <output>{tags.join("|")}</output>
    </main>
  );
}

describe("TagEditor", () => {
  it("adds tags on Enter, comma and blur, ignores blanks and duplicates, removes with × or Backspace", async () => {
    const user = userEvent.setup();
    render(<Harness initial={["a"]} />);
    await expectNoA11yViolations();
    const input = screen.getByLabelText("Tags");
    await user.type(input, "b{Enter}c,  {Enter}a{Enter}d");
    await user.tab();
    expect(screen.getByRole("status")).toHaveTextContent("a|b|c|d");
    await user.click(screen.getByRole("button", { name: "Remove tag b" }));
    expect(screen.getByRole("status")).toHaveTextContent("a|c|d");
    await user.click(input);
    await user.keyboard("{Backspace}");
    expect(screen.getByRole("status")).toHaveTextContent("a|c");
    expect(within(screen.getByRole("list", { name: "Current tags" })).getAllByRole("listitem")).toHaveLength(2);
  });

  it("suggests tags used elsewhere and adds one when picked", () => {
    const { container } = render(<Harness initial={["a"]} suggestions={["a", "biology", "chemistry"]} />);
    expect([...container.querySelectorAll("datalist option")].map((o) => o.getAttribute("value"))).toEqual(["biology", "chemistry"]);
    // picking a suggestion replaces the text in one go
    fireEvent.change(screen.getByLabelText("Tags"), { target: { value: "biology" } });
    expect(screen.getByRole("status")).toHaveTextContent("a|biology");
  });
});

describe("tags in the map", () => {
  const setup = () =>
    renderApp({
      records: [record("M", mindMap(topic("r", "Root", [topic("a", "A", [], { tags: ["bio"] }), topic("b", "B", [], { tags: ["bio", "chem"] }), topic("c", "C")])))],
      settings: { openTabs: ["M"], activeTab: "M" },
    });
  const tagsOf = (app: Awaited<ReturnType<typeof setup>>["app"], id: string) =>
    (app.store.getState().maps.M.map.root.children.find((n) => n.id === id) as TopicNode | undefined)?.tags;

  it("writes tags into the node and offers the map's other tags; a tag goes once no node has it", async () => {
    const user = userEvent.setup();
    const { app, view } = await setup();
    act(() => app.select({ kind: "node", key: "M/c" }));
    const options = () => [...view.container.querySelectorAll("datalist option")].map((o) => o.getAttribute("value"));
    expect(options()).toEqual(["bio", "chem"]);
    await user.type(screen.getByLabelText("Tags"), "new{Enter}");
    expect(tagsOf(app, "c")).toEqual(["new"]);
    // removing chem from its only node, and deleting another node, drops the tags
    act(() => app.select({ kind: "node", key: "M/b" }));
    await user.click(screen.getByRole("button", { name: "Remove tag chem" }));
    act(() => app.select({ kind: "node", key: "M/c" }));
    await user.click(screen.getByRole("button", { name: "Delete node" }));
    act(() => app.select({ kind: "node", key: "M/a" }));
    expect(options()).toEqual([]);
    expect(tagsOf(app, "a")).toEqual(["bio"]);
  });

  it("highlights the nodes carrying the filtered tags and fades the others", async () => {
    const user = userEvent.setup();
    await setup();
    const canvas = screen.getByRole("application");
    const node = (text: string) => within(canvas).getByText(text, { selector: "text" }).closest("[data-key]") as Element;
    await user.click(screen.getByRole("button", { name: "Filter" }));
    await expectNoA11yViolations();
    await user.click(screen.getByLabelText("chem"));
    expect(screen.getByRole("button", { name: "Filter: 1 tag" })).toBeInTheDocument();
    expect(node("B")).toHaveClass("match");
    expect(node("A")).toHaveClass("faded");
    await user.click(screen.getByLabelText("bio"));
    expect(node("A")).toHaveClass("match");
    await user.click(screen.getByRole("button", { name: "Clear filter" }));
    expect(node("A")).not.toHaveClass("faded");
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Filter" })).toHaveAttribute("aria-expanded", "false");
  });

  it("says when the map has no tags", async () => {
    const user = userEvent.setup();
    await renderApp({ records: [record("M", mindMap(topic("r", "Root")))], settings: { openTabs: ["M"], activeTab: "M" } });
    await user.click(screen.getByRole("button", { name: "Filter" }));
    expect(screen.getByText("No tags in this map yet.")).toBeInTheDocument();
    await user.click(document.body);
    expect(screen.getByRole("button", { name: "Filter" })).toHaveAttribute("aria-expanded", "false");
  });
});
