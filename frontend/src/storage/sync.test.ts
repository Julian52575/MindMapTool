import { serializeMap } from "../model/schema";
import { emptyTopic } from "../model/tree";
import type { MindMap } from "../model/types";
import { FakeDriveClient } from "./drive";
import type { MapRecord } from "./record";
import { bumpVersion, keepMine, keepTheirs, pruneImages, pullFromDrive, pushToDrive } from "./sync";

const img = (b: number) => ({ type: "image/webp", data: new Uint8Array([b]).buffer });

function map(version: number, title = "Root", note = ""): MindMap {
  return { schema: 1, version, updatedAt: "2026-01-01T00:00:00.000Z", name: "M", language: "en", root: { ...emptyTopic("r", title), note } };
}

function rec(m: MindMap, extra: Partial<MapRecord> = {}): MapRecord {
  return { folder: "M", map: m, images: {}, pendingSync: true, ...extra };
}

describe("bumpVersion", () => {
  it("increments the counter and stamps the date", () => {
    expect(bumpVersion(map(2), new Date("2026-12-12T00:00:00Z"))).toMatchObject({ version: 3, updatedAt: "2026-12-12T00:00:00.000Z" });
  });
});

describe("pruneImages", () => {
  it("keeps only images a note links to", () => {
    const r = rec(map(1, "R", "![x](images/a.webp)"), { images: { "a.webp": img(1), "b.webp": img(2) } });
    expect(Object.keys(pruneImages(r).images)).toEqual(["a.webp"]);
    const clean = rec(map(1));
    expect(pruneImages(clean)).toBe(clean);
  });
});

describe("pushToDrive", () => {
  it("creates the folder on first save and uploads map and images", async () => {
    const drive = new FakeDriveClient();
    const res = await pushToDrive(drive, rec(map(1, "R", "![x](images/a.webp)"), { images: { "a.webp": img(1) } }));
    expect(res.kind).toBe("saved");
    const id = res.record.driveFolderId!;
    expect(res.record).toMatchObject({ syncedVersion: 1, pendingSync: false });
    expect(await drive.readMap(id)).toBe(serializeMap(map(1, "R", "![x](images/a.webp)")));
    expect(await drive.listImages(id)).toEqual(["a.webp"]);
  });

  it("deletes remote images that are gone locally", async () => {
    const drive = new FakeDriveClient();
    const id = await drive.createMapFolder("M");
    await drive.writeMap(id, serializeMap(map(1)));
    await drive.writeImage(id, "old.webp", new Blob(["x"]));
    await pushToDrive(drive, rec(map(2), { driveFolderId: id, syncedVersion: 1 }));
    expect(await drive.listImages(id)).toEqual([]);
  });

  it("reports a conflict when the remote version moved on", async () => {
    const drive = new FakeDriveClient();
    const id = await drive.createMapFolder("M");
    await drive.writeMap(id, serializeMap(map(5, "Theirs")));
    const res = await pushToDrive(drive, rec(map(4, "Mine"), { driveFolderId: id, syncedVersion: 3 }));
    expect(res).toMatchObject({ kind: "conflict", remote: { version: 5 } });
    expect(await drive.readMap(id)).toContain("Theirs");
  });

  it("treats a first save over an existing remote map as a conflict, unless identical", async () => {
    const drive = new FakeDriveClient();
    const id = await drive.createMapFolder("M");
    await drive.writeMap(id, serializeMap(map(1)));
    expect((await pushToDrive(drive, rec(map(1, "Other"), { driveFolderId: id }))).kind).toBe("conflict");
    expect(await pushToDrive(drive, rec(map(1), { driveFolderId: id }))).toMatchObject({ kind: "saved", record: { syncedVersion: 1 } });
  });

  it("refuses to overwrite an unreadable remote file", async () => {
    const drive = new FakeDriveClient();
    const id = await drive.createMapFolder("M");
    await drive.writeMap(id, "{broken");
    await expect(pushToDrive(drive, rec(map(1), { driveFolderId: id, syncedVersion: 0 }))).rejects.toThrow(/not valid/);
  });

  it("propagates network failures", async () => {
    const drive = new FakeDriveClient();
    drive.failWith = new Error("offline");
    await expect(pushToDrive(drive, rec(map(1)))).rejects.toThrow("offline");
  });
});

describe("conflict resolution", () => {
  async function conflicted() {
    const drive = new FakeDriveClient();
    const id = await drive.createMapFolder("M");
    await drive.writeMap(id, serializeMap(map(5, "Theirs", "![i](images/t.webp)")));
    await drive.writeImage(id, "t.webp", new Blob([new Uint8Array([7])], { type: "image/webp" }));
    return { drive, id, record: rec(map(4, "Mine"), { driveFolderId: id, syncedVersion: 3 }) };
  }

  it("keeps mine one version above theirs", async () => {
    const { drive, id, record } = await conflicted();
    const out = await keepMine(drive, record, map(5, "Theirs"));
    expect(out).toMatchObject({ syncedVersion: 6, map: { version: 6 } });
    expect(await drive.readMap(id)).toContain("Mine");
  });

  it("keeps theirs with its images", async () => {
    const { drive, record } = await conflicted();
    const out = await keepTheirs(drive, record, map(5, "Theirs", "![i](images/t.webp)"));
    expect(out).toMatchObject({ syncedVersion: 5, pendingSync: false, map: { root: { title: "Theirs" } } });
    expect(Object.keys(out.images)).toEqual(["t.webp"]);
  });

  it("fails if the remote changed again meanwhile", async () => {
    const { drive, id, record } = await conflicted();
    await drive.writeMap(id, serializeMap(map(9, "Again")));
    await expect(keepMine(drive, record, map(5))).rejects.toThrow(/changed again/);
  });
});

describe("pullFromDrive", () => {
  it("reads a map folder, or null when empty or invalid", async () => {
    const drive = new FakeDriveClient();
    const id = await drive.createMapFolder("M");
    expect(await pullFromDrive(drive, id, "M")).toBeNull();
    await drive.writeMap(id, "nope");
    expect(await pullFromDrive(drive, id, "M")).toBeNull();
    await drive.writeMap(id, serializeMap(map(3)));
    await drive.writeImage(id, "a.webp", new Blob(["a"], { type: "image/webp" }));
    const r = await pullFromDrive(drive, id, "M");
    expect(r).toMatchObject({ folder: "M", driveFolderId: id, syncedVersion: 3, pendingSync: false });
    expect(Object.keys(r!.images)).toEqual(["a.webp"]);
  });
});

describe("FakeDriveClient", () => {
  it("lists, deletes and reads picked files", async () => {
    const drive = new FakeDriveClient();
    const b = await drive.createMapFolder("B");
    await drive.createMapFolder("A");
    expect((await drive.listMaps()).map((m) => m.folder)).toEqual(["A", "B"]);
    expect(await drive.findMapFolder("B")).toBe(b);
    expect(await drive.findMapFolder("Z")).toBeNull();
    await drive.writeImage(b, "x", new Blob(["x"]));
    await drive.deleteImage(b, "x");
    await expect(drive.readImage(b, "x")).rejects.toThrow();
    await drive.deleteFolder(b);
    await expect(drive.readMap(b)).rejects.toThrow();
    drive.files.set("file1", "{}");
    expect(await drive.readFile("file1")).toBe("{}");
    await expect(drive.readFile("nope")).rejects.toThrow();
  });
});
