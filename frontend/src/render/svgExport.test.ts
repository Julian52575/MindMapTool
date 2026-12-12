import { emptyTopic } from "../model/tree";
import type { MindMap } from "../model/types";
import { layoutMap } from "./layout";
import { neutral, shade } from "./palette";
import { badgeFor } from "./shapes";
import { exportSize, layoutToSvg } from "./svgExport";

const map: MindMap = {
  schema: 1,
  version: 2,
  updatedAt: "",
  name: "Map",
  language: "en",
  root: {
    ...emptyTopic("r", "Root <&>"),
    colour: "green",
    children: [emptyTopic("a", "A"), { id: "p", subMap: { folder: "Gone", visible: true } }],
  },
};

describe("layoutToSvg", () => {
  const layout = layoutMap("M", (f) => (f === "M" ? map : null))!;

  it("writes a standalone, escaped SVG sized to the map, without a background", () => {
    const svg = layoutToSvg(layout, "light", "Map & co");
    const { width, height } = exportSize(layout);
    expect(svg).toContain(`width="${width}" height="${height}"`);
    expect(svg).toContain("Root &lt;&amp;&gt;");
    expect(svg).toContain("<title>Map &amp; co</title>");
    expect(svg).toContain(shade("light", "green").fill);
    expect(svg).toContain('stroke-dasharray="5 3"');
    expect(svg).toContain("⚠️");
    expect(svg).not.toMatch(/<rect[^>]*width="100%"/);
    expect(new DOMParser().parseFromString(svg, "image/svg+xml").querySelector("parsererror")).toBeNull();
  });

  it("uses the dark shades in the dark theme", () => {
    expect(layoutToSvg(layout, "dark", "x")).toContain(neutral("dark").text);
  });
});

describe("badgeFor", () => {
  it("shows sub-map markers only; folded children are counted separately", () => {
    const base = layout0();
    expect(badgeFor({ ...base, hiddenCount: 3 })).toBe("");
    expect(badgeFor({ ...base, pointer: { folder: "S", visible: true, marker: "elsewhere" } })).toBe("↗");
  });
});

function layout0() {
  return layoutMap("M", (f) => (f === "M" ? map : null))!.nodes[0];
}
