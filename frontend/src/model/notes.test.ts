import { imageNameFromUrl, imageRefs, isSafeLink, unreferencedImages } from "./notes";
import { emptyTopic } from "./tree";
import type { TopicNode } from "./types";

describe("notes", () => {
  it("finds image references and unreferenced images", () => {
    expect(imageRefs("![a](images/x.webp) and ![b](images/y.webp)")).toEqual(["x.webp", "y.webp"]);
    const root: TopicNode = {
      ...emptyTopic("r"),
      note: "![a](images/x.webp)",
      children: [{ ...emptyTopic("c"), note: "![b](images/y.webp)" }, { id: "p", subMap: { folder: "S", visible: false } }],
    };
    expect(unreferencedImages(root, ["x.webp", "y.webp", "z.webp"])).toEqual(["z.webp"]);
  });

  it("only accepts images inside images/ and http(s) links", () => {
    expect(imageNameFromUrl("images/x.webp")).toBe("x.webp");
    expect(imageNameFromUrl("./images/x.webp")).toBe("x.webp");
    expect(imageNameFromUrl("images/../secret")).toBeNull();
    expect(imageNameFromUrl("images/.hidden")).toBeNull();
    expect(imageNameFromUrl("https://evil/x.png")).toBeNull();
    expect(isSafeLink("https://a.b")).toBe(true);
    expect(isSafeLink("javascript:alert(1)")).toBe(false);
  });
});
