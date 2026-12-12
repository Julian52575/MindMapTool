import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { expectNoA11yViolations } from "../test/axe";
import { renderApp } from "../test/harness";
import { ResizableTop } from "./ResizableTop";

function Harness({ initial = null as number | null, onHeight }: { initial?: number | null; onHeight: (h: number | null) => void }) {
  const [height, setHeight] = useState(initial);
  return (
    <main>
      <ResizableTop label="Resize" height={height} onHeight={(h) => (setHeight(h), onHeight(h))}>
        <button type="button">Inside</button>
      </ResizableTop>
    </main>
  );
}

describe("ResizableTop", () => {
  // jsdom lays nothing out: give the content a height of 100px.
  beforeEach(() => Object.defineProperty(HTMLElement.prototype, "scrollHeight", { configurable: true, get: () => 100 }));
  afterEach(() => Reflect.deleteProperty(HTMLElement.prototype, "scrollHeight"));

  it("starts at full height and resizes from the keyboard down to the line", async () => {
    const onHeight = vi.fn();
    render(<Harness onHeight={onHeight} />);
    const handle = screen.getByRole("separator", { name: "Resize" });
    expect(handle).toHaveAttribute("aria-valuenow", "100");
    expect(handle).toHaveAttribute("aria-valuemax", "100");
    await expectNoA11yViolations();
    fireEvent.keyDown(handle, { key: "ArrowUp" });
    expect(handle).toHaveAttribute("aria-valuenow", "84");
    fireEvent.keyDown(handle, { key: "Home" });
    expect(handle).toHaveAttribute("aria-valuenow", "0");
    // collapsed content cannot take focus
    expect(screen.getByRole("button", { name: "Inside", hidden: true }).closest("[inert]")).not.toBeNull();
    fireEvent.keyDown(handle, { key: "ArrowDown" });
    expect(handle).toHaveAttribute("aria-valuenow", "16");
    fireEvent.keyDown(handle, { key: "End" });
    expect(onHeight).toHaveBeenLastCalledWith(null);
    fireEvent.keyDown(handle, { key: "a" });
  });

  it("follows a drag, never past the full height or below zero", () => {
    const onHeight = vi.fn();
    render(<Harness onHeight={onHeight} />);
    const handle = screen.getByRole("separator");
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientY: 100 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 60 });
    expect(handle).toHaveAttribute("aria-valuenow", "60");
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 400 });
    expect(handle).toHaveAttribute("aria-valuenow", "100");
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: -400 });
    expect(handle).toHaveAttribute("aria-valuenow", "0");
    fireEvent.pointerUp(handle, { pointerId: 1, clientY: -400 });
    expect(onHeight).toHaveBeenLastCalledWith(0);
    fireEvent.pointerDown(handle, { button: 0, pointerId: 2, clientY: 0 });
    fireEvent.pointerCancel(handle, { pointerId: 2 });
    fireEvent.pointerDown(handle, { button: 2, pointerId: 3, clientY: 0 });
    expect(handle).toHaveAttribute("aria-valuenow", "0");
  });

  it("keeps the toolbar height in the settings", async () => {
    const { app } = await renderApp({ settings: { toolbarHeight: 30 } });
    const handle = screen.getByRole("separator", { name: "Resize the toolbar" });
    expect(handle).toHaveAttribute("aria-valuenow", "30");
    fireEvent.keyDown(handle, { key: "Home" });
    expect(app.store.getState().settings.toolbarHeight).toBe(0);
  });
});
