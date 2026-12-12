import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { serializeMap } from "../model/schema";
import { expectNoA11yViolations } from "../test/axe";
import { FakeAuth, mindMap, record, renderApp, topic } from "../test/harness";
import { Dialog } from "./Dialog";

describe("Dialog", () => {
  it("traps focus, closes on Escape and gives focus back", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const opener = document.createElement("button");
    document.body.append(opener);
    opener.focus();
    const { unmount } = render(
      <Dialog title="Hello" onClose={onClose}>
        <button type="button">First</button>
        <button type="button">Last</button>
      </Dialog>,
    );
    expect(screen.getByRole("dialog", { name: "Hello" })).toHaveAttribute("aria-modal", "true");
    expect(screen.getByRole("button", { name: "First" })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole("button", { name: "Last" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "First" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
    unmount();
    expect(opener).toHaveFocus();
    opener.remove();
  });
});

describe("ConflictDialog", () => {
  it("lets the user keep either version (D9)", async () => {
    const user = userEvent.setup();
    const auth = new FakeAuth();
    const id = await auth.drive.createMapFolder("M");
    await auth.drive.writeMap(id, serializeMap(mindMap(topic("r", "Theirs"), { version: 5 })));
    const { app } = await renderApp({ auth, records: [record("M", mindMap(topic("r", "Mine"), { version: 2 }), { driveFolderId: id, syncedVersion: 1, pendingSync: true })], settings: { openTabs: ["M"], activeTab: "M" } });
    await act(() => app.signIn());
    expect(screen.getByRole("dialog", { name: "This map changed on another device" })).toBeInTheDocument();
    expect(screen.getByText(/Google Drive: version 5/)).toBeInTheDocument();
    await expectNoA11yViolations();
    await user.click(screen.getByRole("button", { name: "Keep the Drive version" }));
    expect(app.store.getState().maps.M.map.root.title).toBe("Theirs");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("can be dismissed for later", async () => {
    const user = userEvent.setup();
    const auth = new FakeAuth();
    const id = await auth.drive.createMapFolder("M");
    await auth.drive.writeMap(id, serializeMap(mindMap(topic("r", "Theirs"), { version: 5 })));
    const { app } = await renderApp({ auth, records: [record("M", mindMap(topic("r", "Mine")), { driveFolderId: id, syncedVersion: 1, pendingSync: true })] });
    await act(() => app.signIn());
    await user.keyboard("{Escape}");
    expect(app.store.getState().conflict).toBeNull();
  });
});
