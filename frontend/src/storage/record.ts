import type { MindMap } from "../model/types";

/** Images are kept as bytes: Blobs do not survive every IndexedDB implementation. */
export interface StoredImage {
  type: string;
  data: ArrayBuffer;
}

/** Everything the app keeps about one map folder, locally and in sync with Drive. */
export interface MapRecord {
  /** Immutable folder name under MindMapTool/ (D10). */
  folder: string;
  map: MindMap;
  images: Record<string, StoredImage>;
  driveFolderId?: string;
  /** The Drive copy's version when last read or written (D30). */
  syncedVersion?: number;
  /** Saved locally but not on Drive yet (D15). */
  pendingSync: boolean;
}

export async function toStoredImage(blob: Blob): Promise<StoredImage> {
  return { type: blob.type, data: await blob.arrayBuffer() };
}

export function toBlob(img: StoredImage): Blob {
  return new Blob([img.data], { type: img.type });
}
