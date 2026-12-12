import { parseMap, serializeMap } from "../model/schema";
import type { MindMap } from "../model/types";
import type { DriveClient } from "./drive";
import type { MapRecord } from "./record";
import { toBlob, toStoredImage } from "./record";
import { unreferencedImages } from "../model/notes";

export type PushResult =
  | { kind: "saved"; record: MapRecord }
  | { kind: "conflict"; record: MapRecord; remote: MindMap };

/** A save: the version counter goes up by one, with the date (D30). */
export function bumpVersion(map: MindMap, now = new Date()): MindMap {
  return { ...map, version: map.version + 1, updatedAt: now.toISOString() };
}

/** Drops images no note links to any more (D25). */
export function pruneImages(record: MapRecord): MapRecord {
  const unused = unreferencedImages(record.map.root, Object.keys(record.images));
  if (!unused.length) return record;
  const images = { ...record.images };
  for (const name of unused) delete images[name];
  return { ...record, images };
}

async function remoteMap(drive: DriveClient, folderId: string): Promise<MindMap | null> {
  const text = await drive.readMap(folderId);
  if (text === null) return null;
  const parsed = parseMap(text);
  // Never overwrite a file we cannot read: it may hold someone's hand edits.
  if (!parsed.ok) throw new Error(`map.json on Drive is not valid: ${parsed.errors[0]}`);
  return parsed.map;
}

async function syncImages(drive: DriveClient, folderId: string, record: MapRecord) {
  const remote = new Set(await drive.listImages(folderId));
  for (const [name, img] of Object.entries(record.images)) if (!remote.has(name)) await drive.writeImage(folderId, name, toBlob(img));
  for (const name of remote) if (!(name in record.images)) await drive.deleteImage(folderId, name);
}

/**
 * Writes a record to Drive unless the Drive copy changed since it was last
 * synced (D9, D30): then the caller asks the user which version to keep.
 */
export async function pushToDrive(drive: DriveClient, record: MapRecord): Promise<PushResult> {
  const folderId = record.driveFolderId ?? (await drive.createMapFolder(record.folder));
  const linked = { ...record, driveFolderId: folderId };
  const remote = await remoteMap(drive, folderId);
  if (remote && remote.version !== record.syncedVersion) {
    if (serializeMap(remote) === serializeMap(record.map)) return { kind: "saved", record: { ...linked, syncedVersion: remote.version, pendingSync: false } };
    return { kind: "conflict", record: linked, remote };
  }
  await drive.writeMap(folderId, serializeMap(record.map));
  await syncImages(drive, folderId, record);
  return { kind: "saved", record: { ...linked, syncedVersion: record.map.version, pendingSync: false } };
}

/** Keeps this device's version: it is written over the remote one, one version above it. */
export async function keepMine(drive: DriveClient, record: MapRecord, remote: MindMap): Promise<MapRecord> {
  const map = { ...record.map, version: Math.max(record.map.version, remote.version) + 1, updatedAt: new Date().toISOString() };
  const result = await pushToDrive(drive, { ...record, map, syncedVersion: remote.version });
  if (result.kind === "conflict") throw new Error("the Drive copy changed again");
  return result.record;
}

/** Keeps the remote version: it replaces the local one, images included. */
export async function keepTheirs(drive: DriveClient, record: MapRecord, remote: MindMap): Promise<MapRecord> {
  return pullImages(drive, { ...record, map: remote, syncedVersion: remote.version, pendingSync: false });
}

async function pullImages(drive: DriveClient, record: MapRecord): Promise<MapRecord> {
  const folderId = record.driveFolderId as string;
  const images: MapRecord["images"] = {};
  for (const name of await drive.listImages(folderId))
    images[name] = record.images[name] ?? (await toStoredImage(await drive.readImage(folderId, name)));
  return { ...record, images };
}

/** Reads a map folder from Drive into a fresh record; null when it holds no readable map.json. */
export async function pullFromDrive(drive: DriveClient, folderId: string, folder: string): Promise<MapRecord | null> {
  const text = await drive.readMap(folderId);
  if (text === null) return null;
  const parsed = parseMap(text);
  if (!parsed.ok) return null;
  return pullImages(drive, { folder, map: parsed.map, images: {}, driveFolderId: folderId, syncedVersion: parsed.map.version, pendingSync: false });
}
