import { serializeMap } from "../model/schema";
import { emptyTopic } from "../model/tree";
import type { MapRecord } from "../storage/record";
import type { DirHandle, FileHandle } from "./localFolder";
import { hasFolderAccess, loadFromDirectory, pickDirectory, saveToDirectory } from "./localFolder";

/** An in-memory directory tree with the File System Access API's shape. */
class MemDir implements DirHandle {
  readonly kind = "directory" as const;
  dirs = new Map<string, MemDir>();
  files = new Map<string, Blob>();
  constructor(readonly name: string) {}

  async getDirectoryHandle(name: string, opts?: { create?: boolean }) {
    let d = this.dirs.get(name);
    if (!d) {
      if (!opts?.create) throw new DOMException("missing", "NotFoundError");
      this.dirs.set(name, (d = new MemDir(name)));
    }
    return d;
  }

  async getFileHandle(name: string, opts?: { create?: boolean }): Promise<FileHandle> {
    if (!this.files.has(name) && !opts?.create) throw new DOMException("missing", "NotFoundError");
    return {
      kind: "file",
      name,
      getFile: async () => this.files.get(name) as Blob,
      createWritable: async () => {
        let data: Blob | string = "";
        return { write: async (d: Blob | string) => void (data = d), close: async () => void this.files.set(name, new Blob([data])) };
      },
    };
  }

  async removeEntry(name: string) {
    this.files.delete(name);
    this.dirs.delete(name);
  }

  async *entries(): AsyncIterable<[string, DirHandle | FileHandle]> {
    for (const [n, d] of this.dirs) yield [n, d];
    for (const n of this.files.keys()) yield [n, await this.getFileHandle(n)];
  }
}

const record = (folder: string, extra: Partial<MapRecord> = {}): MapRecord => ({
  folder,
  map: { schema: 1, version: 2, updatedAt: "2026-01-01T00:00:00.000Z", name: folder, language: "en", root: emptyTopic("r", folder) },
  images: { "a.webp": { type: "image/webp", data: new Uint8Array([5]).buffer } },
  pendingSync: false,
  ...extra,
});

describe("local folders", () => {
  it("saves map folders and reads them back", async () => {
    const root = new MemDir("Maps");
    await saveToDirectory(root, [record("A", { driveFolderId: "d1" }), record("B")]);
    const stale = root.dirs.get("A")!.dirs.get("images")!;
    stale.files.set("old.webp", new Blob(["x"]));
    await saveToDirectory(root, [record("A", { driveFolderId: "d1" })]);
    expect([...stale.files.keys()]).toEqual(["a.webp"]);

    const { records, errors } = await loadFromDirectory(root);
    expect(errors).toEqual([]);
    expect(records.map((r) => r.folder)).toEqual(["A", "B"]);
    expect(records[0]).toMatchObject({ driveFolderId: "d1", syncedVersion: 2 });
    expect(new Uint8Array(records[0].images["a.webp"].data)).toEqual(new Uint8Array([5]));
  });

  it("opens a single map folder, and reports invalid ones", async () => {
    const single = new MemDir("Solo");
    single.files.set("map.json", new Blob([serializeMap(record("Solo").map)]));
    const { records } = await loadFromDirectory(single);
    expect(records).toHaveLength(1);
    expect(records[0].images).toEqual({});

    const parent = new MemDir("P");
    (await parent.getDirectoryHandle("Bad", { create: true })).files.set("map.json", new Blob(["[]"]));
    await parent.getDirectoryHandle("Empty", { create: true });
    parent.files.set("readme.txt", new Blob(["hi"]));
    expect((await loadFromDirectory(parent)).errors).toEqual([{ folder: "Bad", errors: ["The top level must be a JSON object."] }]);
  });

  it("detects and calls the directory picker", async () => {
    expect(hasFolderAccess({} as Window)).toBe(false);
    const dir = new MemDir("x");
    const win = { showDirectoryPicker: vi.fn(async () => dir) } as unknown as Window;
    expect(hasFolderAccess(win)).toBe(true);
    expect(await pickDirectory("read", win)).toBe(dir);
    expect(win).toHaveProperty("showDirectoryPicker");
  });
});
