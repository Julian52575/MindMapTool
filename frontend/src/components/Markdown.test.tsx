import { render, screen } from "@testing-library/react";
import { Markdown } from "./Markdown";

describe("Markdown", () => {
  const images = { "a.webp": { type: "image/webp", data: new ArrayBuffer(1) } };

  it("renders GFM, keeps http(s) links and opens them safely", () => {
    render(<Markdown text={"**b** ~~s~~ [ok](https://example.org) [bad](javascript:alert(1))"} images={{}} />);
    expect(screen.getByText("b").tagName).toBe("STRONG");
    expect(screen.getByText("s").tagName).toBe("DEL");
    expect(screen.getByRole("link", { name: "ok" })).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.queryByRole("link", { name: "bad" })).not.toBeInTheDocument();
    expect(screen.getByText("bad").tagName).toBe("SPAN");
  });

  it("shows images only from images/ and drops raw HTML (D29, D36)", () => {
    const { container } = render(<Markdown text={"![leaf](images/a.webp) ![ext](https://evil.test/x.png) <b>raw</b>"} images={images} />);
    expect(screen.getByRole("img", { name: "leaf" })).toHaveAttribute("src", expect.stringMatching(/^blob:/));
    expect(screen.queryByRole("img", { name: "ext" })).not.toBeInTheDocument();
    expect(screen.getByText("[ext]")).toBeInTheDocument();
    expect(container.querySelector("b")).toBeNull();
  });
});
