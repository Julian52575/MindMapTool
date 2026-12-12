import { downloadBlob, exportFileName, safeFileName, svgToPng } from "../io/image";
import { saveToDirectory, type DirHandle } from "../io/localFolder";
import { exportZip, ZIP_SUFFIX } from "../io/zip";
import { serializeMap } from "../model/schema";
import { layoutMap } from "../render/layout";
import type { ResolvedTheme } from "../render/palette";
import { exportSize, layoutToSvg } from "../render/svgExport";
import type { AppActions } from "./store";

export type ExportKind = "png" | "svg" | "json" | "zip";

/**
 * Exports are self-sufficient (D32): the whole map with every sub-map drawn,
 * named `<map_name>-<save_count>.<format>`.
 */
export async function exportMap(app: AppActions, folder: string, kind: ExportKind, theme: ResolvedTheme): Promise<void> {
  const tree = await app.exportTree(folder);
  const root = tree[folder];
  if (!root) return;
  const { name, version } = root.map;
  if (kind === "json") {
    downloadBlob(new Blob([serializeMap(root.map)], { type: "application/json" }), "map.json");
  } else if (kind === "zip") {
    const bytes = exportZip(Object.values(tree));
    downloadBlob(new Blob([bytes.slice().buffer], { type: "application/zip" }), `${safeFileName(name)}${ZIP_SUFFIX}`);
  } else {
    const layout = layoutMap(folder, (f) => tree[f]?.map ?? null, { expandAll: true });
    if (!layout) return;
    const svg = layoutToSvg(layout, theme, name);
    const blob = kind === "svg" ? new Blob([svg], { type: "image/svg+xml" }) : await svgToPng(svg, exportSize(layout).width, exportSize(layout).height);
    downloadBlob(blob, exportFileName(name, version, kind));
  }
  app.announce(`Exported ${name} as ${kind.toUpperCase()}`);
}

export async function saveMapToDirectory(app: AppActions, folder: string, dir: DirHandle): Promise<void> {
  const tree = await app.exportTree(folder);
  await saveToDirectory(dir, Object.values(tree));
  app.announce(`Saved ${folder} to the folder ${dir.name}`);
}
