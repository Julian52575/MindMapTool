import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoA11yViolations } from "../test/axe";
import { mindMap, record, renderApp, topic } from "../test/harness";

describe("Settings page", () => {
  it("changes the theme, autosave delay and export format", async () => {
    const user = userEvent.setup();
    const { app } = await renderApp({ hash: "#/settings" });
    await expectNoA11yViolations();
    await user.click(screen.getByLabelText("Light"));
    expect(document.documentElement.dataset.theme).toBe("light");
    await user.click(screen.getByLabelText("Dark"));
    expect(document.documentElement.dataset.theme).toBe("dark");
    fireEvent.change(screen.getByRole("slider"), { target: { value: "15" } });
    expect(screen.getByText("Autosave to Google Drive after 15 minutes")).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Default export format"), "svg");
    expect(app.store.getState().settings).toMatchObject({ theme: "dark", autosaveMinutes: 15, exportFormat: "svg" });
    expect(screen.getByLabelText("Language")).toHaveValue("en");
    expect(screen.getAllByText(/Lorem ipsum/)).toHaveLength(2);
  });

  it("hides autosave when Google Drive is not configured, and has no AI link settings", async () => {
    await renderApp({ hash: "#/settings", auth: null });
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Export" })).toBeInTheDocument();
    expect(screen.getByLabelText("Default export format")).toBeInTheDocument();
    expect(screen.queryByText(/Link template/)).not.toBeInTheDocument();
  });

  it("clears the cache only after confirmation", async () => {
    const user = userEvent.setup();
    const { app } = await renderApp({ hash: "#/settings", records: [record("A", mindMap(topic("a", "A")))] });
    expect(screen.getByRole("heading", { name: /Clear local cache/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear local cache…" }));
    const dialog = screen.getByRole("dialog", { name: "Clear local cache?" });
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
    await expectNoA11yViolations();
    await user.keyboard("{Escape}");
    expect(app.store.getState().cached).toEqual(["A"]);
    await user.click(screen.getByRole("button", { name: "Clear local cache…" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Clear cache" }));
    expect(app.store.getState().cached).toEqual([]);
  });
});
