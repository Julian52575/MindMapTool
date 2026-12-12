import type { MapNode } from "./types";
import { isPointer } from "./types";

export const IMAGE_DIR = "images/";
const IMAGE_REF = /images\/([A-Za-z0-9._-]+)/g;

/** Image file names a note links to, inside images/ (D3). */
export function imageRefs(note: string): string[] {
  return [...note.matchAll(IMAGE_REF)].map((m) => m[1]);
}

export function referencedImages(root: MapNode): Set<string> {
  const out = new Set<string>();
  const visit = (n: MapNode) => {
    if (isPointer(n)) return;
    for (const name of imageRefs(n.note)) out.add(name);
    n.children.forEach(visit);
  };
  visit(root);
  return out;
}

/** Image names that no note links to any more (D25). */
export function unreferencedImages(root: MapNode, images: Iterable<string>): string[] {
  const refs = referencedImages(root);
  return [...images].filter((name) => !refs.has(name));
}

/** The image file name for a note URL, or null when it does not point into images/ (D36). */
export function imageNameFromUrl(url: string): string | null {
  const m = /^(?:\.\/)?images\/([A-Za-z0-9._-]+)$/.exec(url);
  return m && !m[1].startsWith(".") ? m[1] : null;
}

export function isSafeLink(url: string): boolean {
  return /^https?:\/\//i.test(url);
}
