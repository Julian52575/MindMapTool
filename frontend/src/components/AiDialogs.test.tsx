import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { prepareHandoff } from "../ai/prompt";
import { AI_TOOLS } from "../ai/tools";
import { serializeMap } from "../model/schema";
import { expectNoA11yViolations } from "../test/axe";
import { mindMap, renderApp, record, topic } from "../test/harness";
import { AiDialog } from "./AiDialog";
import { AiImportDialog } from "./AiImportDialog";

const tool = (id: string) => AI_TOOLS.find((t) => t.id === id)!;
const map = mindMap(topic("r", "Root", [topic("a", "A")]));

describe("AiDialog", () => {
  it("shows the full prompt, warns, and defaults to Cancel (D56)", async () => {
    const onClose = vi.fn();
    render(<AiDialog tool={tool("mistral")} handoff={prepareHandoff(tool("mistral"), map, "fr")} onClose={onClose} open={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    expect(screen.getByText(/third-party service/)).toBeInTheDocument();
    expect(screen.getByText(/sends a pre-filled prompt at once/)).toBeInTheDocument();
    expect((screen.getByLabelText("Prompt") as HTMLTextAreaElement).value).toContain("French (fr)");
    await expectNoA11yViolations();
  });

  it("opens the pre-filled link", async () => {
    const user = userEvent.setup();
    const open = vi.fn();
    const onClose = vi.fn();
    const handoff = prepareHandoff(tool("claude"), map, "en");
    render(<AiDialog tool={tool("claude")} handoff={handoff} onClose={onClose} open={open} />);
    expect(screen.queryByText(/sends a pre-filled prompt/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open with the prompt" }));
    expect(open).toHaveBeenCalledWith(handoff.link.url);
    expect(onClose).toHaveBeenCalled();
  });

  it("copies the prompt and opens the home page without pre-fill", async () => {
    const user = userEvent.setup();
    const open = vi.fn();
    const handoff = prepareHandoff(tool("gemini"), map, "en");
    render(<AiDialog tool={tool("gemini")} handoff={handoff} onClose={vi.fn()} open={open} />);
    expect(screen.queryByRole("button", { name: "Open with the prompt" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open without the prompt" }));
    expect(open).toHaveBeenCalledWith(tool("gemini").home);
    expect(await navigator.clipboard.readText()).toBe(handoff.prompt);
    expect(screen.getByRole("status")).toHaveTextContent("Prompt copied. Paste it into Gemini.");
    await user.click(screen.getByRole("button", { name: "Copy prompt" }));
    expect(screen.getByRole("status")).toHaveTextContent("Copied.");
  });
});

describe("AiImportDialog", () => {
  it("hides validation details and offers a message for the AI (D48)", async () => {
    const user = userEvent.setup();
    render(<AiImportDialog current={map} onApply={vi.fn()} onClose={vi.fn()} />);
    await user.click(screen.getByLabelText(/Paste the AI's reply/));
    await user.paste('{"root": {"note": 3}}');
    await user.click(screen.getByRole("button", { name: "Check" }));
    expect(screen.getByRole("alert")).toHaveTextContent("cannot be imported");
    expect(screen.queryByText(/root.title/)).not.toBeInTheDocument();
    await expectNoA11yViolations();
    await user.click(screen.getByRole("button", { name: "Copy message for the AI" }));
    expect(await navigator.clipboard.readText()).toContain("- root.title must be a string");
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("button", { name: "Check" })).toBeInTheDocument();
  });

  it("lists the changes and applies them on confirmation", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(<AiImportDialog current={map} onApply={onApply} onClose={vi.fn()} />);
    await user.click(screen.getByLabelText(/Paste the AI's reply/));
    await user.paste(`\`\`\`json\n${JSON.stringify({ root: { id: "r", title: "Root", children: [{ id: "a", title: "A2" }, { title: "New" }] } })}\n\`\`\``);
    await user.click(screen.getByRole("button", { name: "Check" }));
    expect(within(screen.getByRole("heading", { name: "Added (1)" }).parentElement!).getByText("New")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Changed (1)" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Apply changes" }));
    expect(onApply.mock.calls[0][0].root.children).toHaveLength(2);
  });

  it("says when nothing changes", async () => {
    const user = userEvent.setup();
    render(<AiImportDialog current={map} onApply={vi.fn()} onClose={vi.fn()} />);
    await user.upload(screen.getByLabelText("Or choose a file…"), new File([serializeMap(map)], "map.json", { type: "application/json" }));
    expect(await screen.findByText("The result does not change any node.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Apply changes" })).toBeDisabled();
  });
});

describe("AI flow in the toolbar", () => {
  it("opens the hand-off dialog for the chosen tool and applies an import undoably", async () => {
    const user = userEvent.setup();
    const { app } = await renderApp({ records: [record("M", map)], settings: { openTabs: ["M"], activeTab: "M" } });
    await user.selectOptions(screen.getByLabelText("AI tool"), "chatgpt");
    await user.click(screen.getByRole("button", { name: /Ask ChatGPT/ }));
    expect(screen.getByRole("dialog", { name: "Open ChatGPT" })).toBeInTheDocument();
    expect(screen.getByText(/when you are not signed in/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    await user.click(screen.getByRole("button", { name: "Import AI result…" }));
    await user.click(screen.getByLabelText(/Paste the AI's reply/));
    await user.paste(JSON.stringify({ root: { id: "r", title: "Root", children: [{ id: "a", title: "A" }, { title: "B" }] } }));
    await user.click(screen.getByRole("button", { name: "Check" }));
    await user.click(screen.getByRole("button", { name: "Apply changes" }));
    expect(app.store.getState().maps.M.map.root.children).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(app.store.getState().maps.M.map.root.children).toHaveLength(1);
  });
});
