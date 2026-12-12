import { IDBFactory } from "fake-indexeddb";
import { emptyTopic } from "../model/tree";
import { memoryCache, openCache } from "./cache";
import type { MapRecord } from "./record";
import { toBlob, toStoredImage } from "./record";

const record = (folder: string): MapRecord => ({
  folder,
  map: { schema: 1, version: 1, updatedAt: "", name: folder, language: "en", root: emptyTopic("r", folder) },
  images: { "a.webp": { type: "image/webp", data: new Uint8Array([1, 2, 3]).buffer } },
  pendingSync: true,
});

describe.each([
  ["IndexedDB", () => openCache("test", new IDBFactory())],
  ["memory", () => memoryCache()],
])("%s cache", (_, make) => {
  it("stores, lists, deletes and clears records", async () => {
    const cache = make();
    expect(await cache.get("B")).toBeNull();
    await cache.put(record("B"));
    await cache.put(record("A"));
    expect(await cache.list()).toEqual(["A", "B"]);
    const got = await cache.get("B");
    expect(got?.map.name).toBe("B");
    expect(new Uint8Array(got!.images["a.webp"].data)).toEqual(new Uint8Array([1, 2, 3]));
    await cache.delete("B");
    expect(await cache.list()).toEqual(["A"]);
    await cache.clear();
    expect(await cache.list()).toEqual([]);
  });
});

describe("stored images", () => {
  it("round-trips a blob", async () => {
    const stored = await toStoredImage(new Blob([new Uint8Array([9, 8])], { type: "image/webp" }));
    const blob = toBlob(stored);
    expect(blob.type).toBe("image/webp");
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(new Uint8Array([9, 8]));
  });
});
