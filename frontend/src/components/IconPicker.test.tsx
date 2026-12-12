import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { EMOJI } from "../model/schema";
import { expectNoA11yViolations } from "../test/axe";
import { IconPicker } from "./IconPicker";
import { ICONS } from "./icons";

function Harness({ initial }: { initial?: string }) {
  const [icon, setIcon] = useState(initial);
  return (
    <main>
      <IconPicker label="Icon" value={icon} onChange={setIcon} />
      <output>{icon ?? "none"}</output>
    </main>
  );
}

describe("IconPicker (D78)", () => {
  it("offers only emoji the file format keeps, each once", () => {
    expect(ICONS.every(([emoji]) => EMOJI.test(emoji))).toBe(true);
    expect(new Set(ICONS.map(([emoji]) => emoji)).size).toBe(ICONS.length);
  });

  it("opens a grid, picks by click, and can clear the icon", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const trigger = screen.getByRole("button", { name: "Icon: No icon" });
    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expectNoA11yViolations();
    expect(screen.getByRole("button", { name: "No icon" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Launch" }));
    expect(screen.getByRole("status")).toHaveTextContent("🚀");
    expect(screen.getByRole("button", { name: "Icon: Launch" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Icon: Launch" }));
    expect(screen.getByRole("button", { name: "Launch" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Launch" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "No icon" }));
    expect(screen.getByRole("status")).toHaveTextContent("none");
  });

  it("moves with the arrow keys, picks with Enter, closes with Escape or a click outside", async () => {
    const user = userEvent.setup();
    render(<Harness initial="💡" />);
    const trigger = screen.getByRole("button", { name: "Icon: Idea" });
    await user.click(trigger);
    expect(screen.getByRole("button", { name: "Idea" })).toHaveFocus();
    await user.keyboard("{ArrowRight}{ArrowDown}");
    // "No icon" takes the first cell, so Idea is cell 1; right then down lands on cell 10
    expect(screen.getByRole("button", { name: "Goal" })).toHaveFocus();
    await user.keyboard("{ArrowLeft}{ArrowUp}{Home}");
    expect(screen.getByRole("button", { name: "No icon" })).toHaveFocus();
    await user.keyboard("{End}");
    expect(screen.getByRole("button", { name: "Thinking" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("💡");
    await user.click(trigger);
    await user.keyboard("{ArrowRight}{Enter}");
    expect(screen.getByRole("status")).toHaveTextContent("⭐");
    await user.click(screen.getByRole("button", { name: "Icon: Star" }));
    await user.click(document.body);
    expect(screen.getByRole("button", { name: "Icon: Star" })).toHaveAttribute("aria-expanded", "false");
  });

  it("shows an icon from elsewhere that is not in the list", () => {
    render(<Harness initial="🦄" />);
    expect(screen.getByRole("button", { name: "Icon: 🦄" })).toBeInTheDocument();
  });
});
