import { IMAGE_DIR } from "../model/notes";
import { serializeMap } from "../model/schema";
import type { MapRecord, StoredImage } from "../storage/record";
import type { ImportResult } from "./zip";
import { LINK_FILE, linkText, mimeFor, recordFromFiles } from "./zip";

/** The slice of the File System Access API the app uses (D14). */
export interface DirHandle {
  readonly kind: "directory";
  readonly name: string;
  getDirectoryHandle(name: string, opts?: { create?: boolean }): Promise<DirHandle>;
  getFileHandle(name: string, opts?: { create?: boolean }): Promise<FileHandle>;
  removeEntry(name: string): Promise<void>;
  entries(): AsyncIterable<[string, DirHandle | FileHandle]>;
}

export interface FileHandle {
  readonly kind: "file";
  readonly name: string;
  getFile(): Promise<Blob>;
  createWritable(): Promise<{ write(data: Blob | string): Promise<void>; close(): Promise<void> }>;
}

type PickerWindow = Window & { showDirectoryPicker?: (opts?: { mode?: "read" | "readwrite" }) => Promise<DirHandle> };

export function hasFolderAccess(win: Window = window): boolean {
  return typeof (win as PickerWindow).showDirectoryPicker === "function";
}

export function pickDirectory(mode: "read" | "readwrite", win: Window = window): Promise<DirHandle> {
  return (win as PickerWindow).showDirectoryPicker!({ mode });
}

async function writeFile(dir: DirHandle, name: string, data: Blob | string) {
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await w.write(data);
  await w.close();
}

async function tryFile(dir: DirHandle, name: string): Promise<string | undefined> {
  try {
    return await (await (await dir.getFileHandle(name)).getFile()).text();
  } catch {
    return undefined;
  }
}

/** Writes each map as `<folder>/map.json` plus `images/` into the chosen directory. */
export async function saveToDirectory(root: DirHandle, records: MapRecord[]): Promise<void> {
  for (const r of records) {
    const dir = await root.getDirectoryHandle(r.folder, { create: true });
    await writeFile(dir, "map.json", serializeMap(r.map));
    const link = linkText(r);
    if (link) await writeFile(dir, LINK_FILE, link);
    const images = await dir.getDirectoryHandle(IMAGE_DIR.slice(0, -1), { create: true });
    const keep = new Set(Object.keys(r.images));
    for await (const [name, entry] of images.entries()) if (entry.kind === "file" && !keep.has(name)) await images.removeEntry(name);
    for (const [name, img] of Object.entries(r.images)) await writeFile(images, name, new Blob([img.data], { type: img.type }));
  }
}

async function readFolder(dir: DirHandle): Promise<ImportResult["records"][number] | ImportResult["errors"][number] | null> {
  const mapText = await tryFile(dir, "map.json");
  if (mapText === undefined) return null;
  const images: Record<string, StoredImage> = {};
  try {
    const imgDir = await dir.getDirectoryHandle("images");
    for await (const [name, entry] of imgDir.entries())
      if (entry.kind === "file" && !name.startsWith(".")) images[name] = { type: mimeFor(name), data: await (await entry.getFile()).arrayBuffer() };
  } catch {
    // no images/ folder
  }
  return recordFromFiles({ folder: dir.name, mapText, linkText: await tryFile(dir, LINK_FILE), images });
}

/** Opens a map folder, or a folder of map folders. */
export async function loadFromDirectory(root: DirHandle): Promise<ImportResult> {
  const result: ImportResult = { records: [], errors: [] };
  const add = (r: Awaited<ReturnType<typeof readFolder>>) => {
    if (!r) return;
    if ("errors" in r) result.errors.push(r);
    else result.records.push(r);
  };
  const own = await readFolder(root);
  if (own) {
    add(own);
    return result;
  }
  for await (const [, entry] of root.entries()) if (entry.kind === "directory") add(await readFolder(entry));
  return result;
}
