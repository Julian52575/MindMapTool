import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoA11yViolations } from "../test/axe";
import { mindMap, record, renderApp, topic } from "../test/harness";

const map = () =>
  record(
    "M",
    mindMap(
      topic("r", "Root", [
        topic("a", "Alpha", [topic("a1", "Alpha one")], { note: "**bold** note", tags: ["t1"], icon: "🌱" }),
        topic("b", "Beta", [{ id: "p", subMap: { folder: "Sub", visible: false } }]),
      ]),
    ),
  );

describe("Parser page", () => {
  it("asks for a map when none is open", async () => {
    await renderApp({ hash: "#/parser" });
    expect(screen.getByText(/Open a map on the Mind mapping page/)).toBeInTheDocument();
  });

  it("walks in-order by default with an n of N counter, empty notes included", async () => {
    const user = userEvent.setup();
    await renderApp({ hash: "#/parser", records: [map()], settings: { openTabs: ["M"], activeTab: "M" } });
    expect(screen.getByText("1 of 4")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Alpha one" })).toBeInTheDocument();
    expect(screen.getByText("No note.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    await expectNoA11yViolations();

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByRole("heading", { level: 2, name: "Alpha" })).toHaveTextContent("🌱 Alpha");
    expect(screen.getByText("bold")).toHaveProperty("tagName", "STRONG");
    expect(screen.getByRole("list", { name: "Tags" })).toHaveTextContent("t1");
    expect(screen.getByRole("navigation", { name: "Path" })).toHaveTextContent("Root");

    fireEvent.keyDown(screen.getByRole("article"), { key: "ArrowRight" });
    fireEvent.keyDown(screen.getByRole("article"), { key: "ArrowRight" });
    expect(screen.getByText("4 of 4")).toBeInTheDocument();
    expect(screen.getByText(/This node has sub-maps/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open “Sub”" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("article"), { key: "ArrowLeft" });
    expect(screen.getByText("3 of 4")).toBeInTheDocument();
  });

  it("switches the walk order", async () => {
    const user = userEvent.setup();
    await renderApp({ hash: "#/parser", records: [map()], settings: { openTabs: ["M"], activeTab: "M" } });
    await user.selectOptions(screen.getByLabelText("Walk order"), "pre");
    expect(screen.getByRole("heading", { level: 2, name: "Root" })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Walk order"), "post");
    expect(screen.getByRole("heading", { level: 2, name: "Alpha one" })).toBeInTheDocument();
  });
});
