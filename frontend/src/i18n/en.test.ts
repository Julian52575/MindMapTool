import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import i18n from ".";

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return sources(p);
    return /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
  });
}

describe("English strings", () => {
  it("define every literal key the sources use", () => {
    const keys = new Set<string>();
    for (const file of sources(join(__dirname, "..")))
      for (const m of readFileSync(file, "utf8").matchAll(/\bt\(\s*"([a-zA-Z]+\.[\w.]+)"/g)) keys.add(m[1]);
    const missing = [...keys].filter((k) => !i18n.exists(k) && !i18n.exists(`${k}_one`));
    expect(missing).toEqual([]);
    expect(keys.size).toBeGreaterThan(100);
  });

  it("define the keys built at run time", () => {
    const dynamic = [
      ...["title", "icon", "colour", "tags", "collapsed", "note", "image"].map((f) => `panel.change.${f}`),
      ...["in", "pre", "post"].map((o) => `parser.orders.${o}`),
      ...["light", "dark", "system"].map((x) => `settings.themes.${x}`),
      ...["idle", "saving", "saved", "local"].map((x) => `sync.${x}`),
      ...["png", "svg"].map((x) => `toolbar.export_${x}`),
      ...["red", "orange", "yellow", "green", "teal", "blue", "purple", "pink", "gray"].map((c) => `colours.${c}`),
    ];
    expect(dynamic.filter((k) => !i18n.exists(k))).toEqual([]);
  });
});
