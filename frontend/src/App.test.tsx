import { act, screen } from "@testing-library/react";
import { expectNoA11yViolations } from "./test/axe";
import { renderApp } from "./test/harness";

describe("App", () => {
  it("shows the pages, the empty state and the build hash", async () => {
    await renderApp();
    expect(screen.getByRole("link", { name: "Mind mapping" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByText(/No map is open/)).toBeInTheDocument();
    expect(screen.getByText(/^Build /)).toBeInTheDocument();
    expect(screen.getByText(/Google Drive: (not connected|not configured) · Not saved yet/)).toBeInTheDocument();
    await expectNoA11yViolations();
  });

  it("routes with the hash (D19)", async () => {
    await renderApp({ hash: "#/settings" });
    expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeInTheDocument();
    await act(async () => {
      location.hash = "#/parser";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(screen.getByRole("heading", { level: 1, name: "Parser" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Parser" })).toHaveAttribute("aria-current", "page");
  });

  it("applies the theme to the document", async () => {
    await renderApp({ settings: { theme: "dark" } });
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("syncs when the connection comes back", async () => {
    const { app } = await renderApp();
    await act(async () => {
      window.dispatchEvent(new Event("offline"));
    });
    expect(app.store.getState().online).toBe(false);
    await act(async () => {
      window.dispatchEvent(new Event("online"));
    });
    expect(app.store.getState().online).toBe(true);
  });
});
