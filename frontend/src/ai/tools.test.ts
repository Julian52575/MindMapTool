import { AI_TOOLS, buildLink, LINK_CAP } from "./tools";

describe("AI tools", () => {
  it("ships the four first tools with the observed templates", () => {
    expect(AI_TOOLS.map((t) => t.id)).toEqual(["claude", "chatgpt", "gemini", "mistral"]);
    expect(AI_TOOLS.find((t) => t.id === "gemini")?.link).toBe("");
  });



  it("builds links, falling back home when absent, too long or unencodable", () => {
    const t = { link: "https://a/?q={prompt}", home: "https://a/" };
    expect(buildLink(t, "a b")).toEqual({ url: "https://a/?q=a%20b", kind: "link" });
    expect(buildLink({ link: "", home: "https://h" }, "x")).toEqual({ url: "https://h", kind: "home" });
    expect(buildLink(t, "x".repeat(LINK_CAP))).toEqual({ url: "https://a/", kind: "long" });
    expect(buildLink(t, "\ud800")).toEqual({ url: "https://a/", kind: "long" });
  });
});
