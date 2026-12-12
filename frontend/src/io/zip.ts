import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { IMAGE_DIR } from "../model/notes";
import { isValidFolderName, parseMap, serializeMap } from "../model/schema";
import type { MapRecord, StoredImage } from "../storage/record";

export const ZIP_SUFFIX = ".mindmap.zip";
/** Keeps a local copy linked to its Drive folder (D31); map.json itself stays as specified (D60). */
export const LINK_FILE = ".mindmaptool.json";

const MIME: Record<string, string> = { webp: "image/webp", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif" };

export function mimeFor(name: string): string {
  return MIME[name.split(".").pop()?.toLowerCase() ?? ""] ?? "application/octet-stream";
}

export interface FolderFiles {
  folder: string;
  mapText: string;
  linkText?: string;
  images: Record<string, StoredImage>;
}

export interface ImportResult {
  records: MapRecord[];
  errors: { folder: string; errors: string[] }[];
}

/** Turns the files of one map folder into a record; shared by zip and local-folder import. */
export function recordFromFiles(files: FolderFiles): MapRecord | { folder: string; errors: string[] } {
  const parsed = parseMap(files.mapText);
  if (!parsed.ok) return { folder: files.folder, errors: parsed.errors };
  let driveFolderId: string | undefined;
  try {
    const link = JSON.parse(files.linkText ?? "{}") as { driveFolderId?: unknown };
    if (typeof link.driveFolderId === "string") driveFolderId = link.driveFolderId;
  } catch {
    // a broken link file only loses the Drive link
  }
  // A Drive-linked copy is compared against Drive as if last synced at its own version (D15).
  return { folder: files.folder, map: parsed.map, images: files.images, driveFolderId, syncedVersion: driveFolderId ? parsed.map.version : undefined, pendingSync: true };
}

export function linkText(record: MapRecord): string | null {
  return record.driveFolderId ? `${JSON.stringify({ driveFolderId: record.driveFolderId })}\n` : null;
}

/** The complete project: each map folder with its map.json and images (D43). */
export function exportZip(records: MapRecord[]): Uint8Array {
  const tree: Record<string, Uint8Array> = {};
  for (const r of records) {
    tree[`${r.folder}/map.json`] = strToU8(serializeMap(r.map));
    const link = linkText(r);
    if (link) tree[`${r.folder}/${LINK_FILE}`] = strToU8(link);
    for (const [name, img] of Object.entries(r.images)) tree[`${r.folder}/${IMAGE_DIR}${name}`] = new Uint8Array(img.data);
  }
  return zipSync(tree, { level: 6 });
}

/** Reads every map folder in a zip; a bare map.json at the top level becomes `fallbackFolder`. */
export function importZip(bytes: Uint8Array, fallbackFolder: string): ImportResult {
  const entries = unzipSync(bytes);
  const folders = new Map<string, FolderFiles>();
  const get = (folder: string) => {
    let f = folders.get(folder);
    if (!f) folders.set(folder, (f = { folder, mapText: "", images: {} }));
    return f;
  };
  for (const [path, data] of Object.entries(entries)) {
    const parts = path.split("/");
    if (parts.length === 1) parts.unshift(fallbackFolder);
    const [folder, ...rest] = parts;
    const file = rest.join("/");
    if (!isValidFolderName(folder) || file === "") continue;
    if (file === "map.json") get(folder).mapText = strFromU8(data);
    else if (file === LINK_FILE) get(folder).linkText = strFromU8(data);
    else if (rest.length === 2 && rest[0] === "images" && /^[A-Za-z0-9._-]+$/.test(rest[1]) && !rest[1].startsWith("."))
      get(folder).images[rest[1]] = { type: mimeFor(rest[1]), data: data.slice().buffer };
  }
  const result: ImportResult = { records: [], errors: [] };
  for (const files of folders.values()) {
    if (!files.mapText) continue;
    const r = recordFromFiles(files);
    if ("errors" in r) result.errors.push(r);
    else result.records.push(r);
  }
  return result;
}
