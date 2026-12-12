import { isValidFolderName } from "./schema";

/** An immutable folder name (D10) derived from a display name, unique among `taken`. */
export function folderNameFor(displayName: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const base =
    displayName
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "map";
  let name = base;
  for (let i = 2; used.has(name) || !isValidFolderName(name); i++) name = `${base}-${i}`;
  return name;
}
