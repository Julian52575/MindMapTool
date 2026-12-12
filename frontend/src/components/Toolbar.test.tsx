import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { strToU8, zipSync } from "fflate";
import { serializeMap } from "../model/schema";
import { expectNoA11yViolations } from "../test/axe";
import { FakeAuth, mindMap, record, renderApp, topic } from "../test/harness";

const map = (title = "Map") => mindMap(topic("r", title, [topic("a", "A")]));

/** The toolbar opens file pickers with a detached input; intercept its click. */
function interceptFilePicker(file: File) {
  const click = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(function (this: HTMLInputElement) {
    Object.defineProperty(this, "files", { value: [file] });
    this.onchange?.(new Event("change"));
  });
  return click;
}

describe("Toolbar", () => {
  afterEach(() => vi.restoreAllMocks());

  it("is accessible and connects to Google Drive", async () => {
    const user = userEvent.setup();
    const { app } = await renderApp({ records: [record("M", map())], settings: { openTabs: ["M"], activeTab: "M" } });
    await expectNoA11yViolations();
    await user.click(screen.getByRole("button", { name: "Connect Google Drive" }));
    expect(app.store.getState().auth).toBe("signedIn");
    expect(screen.getByText("Saved to Google Drive")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Disconnect Google Drive" }));
    expect(app.store.getState().auth).toBe("signedOut");
  });

  it("explains when Google is not configured, and shows sign-in errors", async () => {
    await renderApp({ auth: null });
    expect(screen.getByText("Google Drive is not configured in this build")).toBeInTheDocument();
  });

  it("shows a sign-in error", async () => {
    const user = userEvent.setup();
    const auth = new FakeAuth();
    auth.fail = new Error("popup closed");
    await renderApp({ auth });
    await user.click(screen.getByRole("button", { name: "Connect Google Drive" }));
    expect(screen.getByText("Google sign-in failed: popup closed")).toBeInTheDocument();
  });

  it("imports a map.json and a project zip", async () => {
    const user = userEvent.setup();
    const { app } = await renderApp();
    interceptFilePicker(new File([serializeMap(map("Imported"))], "map.json"));
    await user.click(screen.getByRole("button", { name: "Import" }));
    await user.click(screen.getByRole("button", { name: "Map file (map.json)…" }));
    await vi.waitFor(() => expect(app.store.getState().settings.activeTab).toBe("Imported"));

    vi.restoreAllMocks();
    const zip = zipSync({ "Z/map.json": strToU8(serializeMap(map("Zed"))), "Bad/map.json": strToU8("{}") });
    interceptFilePicker(new File([zip.slice().buffer], "proj.mindmap.zip"));
    await user.click(screen.getByRole("button", { name: "Import" }));
    await user.click(screen.getByRole("button", { name: "Project (.mindmap.zip)…" }));
    await vi.waitFor(() => expect(app.store.getState().settings.activeTab).toBe("Z"));
  });

  it("reports an invalid map file", async () => {
    const user = userEvent.setup();
    const { app } = await renderApp();
    interceptFilePicker(new File(["[]"], "map.json"));
    await user.click(screen.getByRole("button", { name: "Import" }));
    await user.click(screen.getByRole("button", { name: "Map file (map.json)…" }));
    await vi.waitFor(() => expect(app.store.getState().message).toMatch(/not a valid map/));
  });

  it("exports map.json, SVG and the zip with the documented names", async () => {
    const user = userEvent.setup();
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    await renderApp({ records: [record("M", map("Photosynthesis"))], settings: { openTabs: ["M"], activeTab: "M", exportFormat: "svg" } });
    const exportMenu = () => screen.getByRole("button", { name: /^Export/ });
    await user.click(exportMenu());
    const items = within(exportMenu().parentElement as HTMLElement).getAllByRole("button").slice(1);
    expect(items[0]).toHaveTextContent("SVG image (default)");
    await user.click(items[0]);
    await user.click(exportMenu());
    await user.click(screen.getByRole("button", { name: "Map file (map.json)" }));
    await user.click(exportMenu());
    await user.click(screen.getByRole("button", { name: "Project (.mindmap.zip)" }));
    await vi.waitFor(() => expect(names).toEqual(["Photosynthesis-1.svg", "map.json", "Photosynthesis.mindmap.zip"]));
  });

  it("opens maps from the open dialog and closes menus with Escape", async () => {
    const user = userEvent.setup();
    const { app } = await renderApp({ records: [record("M", map()), record("N", map("N"))] });
    await user.click(screen.getByRole("button", { name: "Open…" }));
    const dialog = screen.getByRole("dialog", { name: "Open a map" });
    await expectNoA11yViolations();
    await user.click(within(dialog).getByRole("button", { name: "N" }));
    expect(app.store.getState().settings.activeTab).toBe("N");

    const menu = screen.getByRole("button", { name: "Import" });
    await user.click(menu);
    expect(menu).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}");
    expect(menu).toHaveAttribute("aria-expanded", "false");
    expect(menu).toHaveFocus();
  });

  it("saves now and deletes the open map", async () => {
    const user = userEvent.setup();
    const { app } = await renderApp({ records: [record("M", map())], settings: { openTabs: ["M"], activeTab: "M" } });
    act(() => app.commit("e", [{ folder: "M", after: { ...app.store.getState().maps.M.map, name: "X" } }]));
    await user.click(screen.getByRole("button", { name: "Save now" }));
    expect(screen.getByText("Saved on this device")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete map" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(app.store.getState().cached).toEqual([]);
    expect(screen.getByText(/No map is open/)).toBeInTheDocument();
  });
});
