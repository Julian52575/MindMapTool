import { strToU8, zipSync } from "fflate";
import { serializeMap } from "../model/schema";
import { emptyTopic } from "../model/tree";
import type { MapRecord } from "../storage/record";
import { exportZip, importZip, LINK_FILE, mimeFor } from "./zip";

const record = (folder: string, extra: Partial<MapRecord> = {}): MapRecord => ({
  folder,
  map: { schema: 1, version: 4, updatedAt: "2026-01-01T00:00:00.000Z", name: folder, language: "en", root: emptyTopic("r", folder) },
  images: { "a.webp": { type: "image/webp", data: new Uint8Array([1, 2]).buffer } },
  pendingSync: false,
  ...extra,
});

describe("zip", () => {
  it("round-trips map folders with images and the Drive link", () => {
    const bytes = exportZip([record("A", { driveFolderId: "drive123" }), record("B")]);
    const { records, errors } = importZip(bytes, "x");
    expect(errors).toEqual([]);
    expect(records.map((r) => r.folder)).toEqual(["A", "B"]);
    expect(records[0]).toMatchObject({ driveFolderId: "drive123", syncedVersion: 4, pendingSync: true });
    expect(records[1].driveFolderId).toBeUndefined();
    expect(new Uint8Array(records[0].images["a.webp"].data)).toEqual(new Uint8Array([1, 2]));
  });

  it("accepts a bare map.json and reports invalid maps", () => {
    const bytes = zipSync({
      "map.json": strToU8(serializeMap(record("Top").map)),
      "Bad/map.json": strToU8("{}"),
      "Bad/images/x.webp": new Uint8Array([1]),
      "NoMap/images/x.webp": new Uint8Array([1]),
      "../evil/map.json": strToU8("{}"),
      "C/map.json": strToU8(serializeMap(record("C").map)),
      [`C/${LINK_FILE}`]: strToU8("{broken"),
      "C/images/.hidden": new Uint8Array([1]),
      "C/images/deep/x.webp": new Uint8Array([1]),
    });
    const { records, errors } = importZip(bytes, "Fallback");
    expect(records.map((r) => r.folder)).toEqual(["Fallback", "C"]);
    expect(records[1].images).toEqual({});
    expect(records[1].driveFolderId).toBeUndefined();
    expect(errors).toEqual([{ folder: "Bad", errors: ["root is missing"] }]);
  });

  it("guesses image types from extensions", () => {
    expect(mimeFor("a.WEBP")).toBe("image/webp");
    expect(mimeFor("a.jpg")).toBe("image/jpeg");
    expect(mimeFor("a")).toBe("application/octet-stream");
  });
});
