import type { DriveClient, DriveFolderRef } from "./drive";
import { DriveAuthError } from "./drive";

const API = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const FOLDER = "application/vnd.google-apps.folder";
export const APP_FOLDER = "MindMapTool";
const MAP_FILE = "map.json";
const IMAGES = "images";

/** Returns an access token; `refresh` asks for a new one after a 401. */
export type TokenSource = (refresh: boolean) => Promise<string>;

interface FileRef {
  id: string;
  name: string;
}

const quote = (s: string) => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;

/** Drive REST v3 with the `drive.file` scope (D1): the app only sees what it created or was picked. */
export class GoogleDriveClient implements DriveClient {
  private rootId: Promise<string> | null = null;

  constructor(
    private readonly token: TokenSource,
    private readonly fetcher: typeof fetch = (...a) => fetch(...a),
  ) {}

  private async request(url: string, init: RequestInit = {}): Promise<Response> {
    for (const refresh of [false, true]) {
      const headers = new Headers(init.headers);
      headers.set("Authorization", `Bearer ${await this.token(refresh)}`);
      const res = await this.fetcher(url, { ...init, headers });
      if (res.status === 401) continue;
      if (!res.ok) throw new Error(`Google Drive request failed: ${res.status} ${await res.text()}`);
      return res;
    }
    throw new DriveAuthError();
  }

  private async list(q: string): Promise<FileRef[]> {
    const out: FileRef[] = [];
    let pageToken = "";
    do {
      const params = new URLSearchParams({ q: `${q} and trashed=false`, fields: "nextPageToken,files(id,name)", pageSize: "1000" });
      if (pageToken) params.set("pageToken", pageToken);
      const body = (await (await this.request(`${API}?${params}`)).json()) as { files: FileRef[]; nextPageToken?: string };
      out.push(...body.files);
      pageToken = body.nextPageToken ?? "";
    } while (pageToken);
    return out;
  }

  private async find(parent: string, name: string, folder = false): Promise<string | null> {
    const type = folder ? ` and mimeType='${FOLDER}'` : ` and mimeType!='${FOLDER}'`;
    return (await this.list(`${quote(parent)} in parents and name=${quote(name)}${type}`))[0]?.id ?? null;
  }

  private async mkdir(parent: string, name: string): Promise<string> {
    const res = await this.request(API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, mimeType: FOLDER, parents: [parent] }),
    });
    return ((await res.json()) as FileRef).id;
  }

  private root(): Promise<string> {
    this.rootId ??= (async () => (await this.find("root", APP_FOLDER, true)) ?? this.mkdir("root", APP_FOLDER))();
    // A failed lookup must not stick.
    this.rootId.catch(() => (this.rootId = null));
    return this.rootId;
  }

  private async upload(parent: string, name: string, body: Blob): Promise<void> {
    const existing = await this.find(parent, name);
    if (existing) {
      await this.request(`${UPLOAD}/${existing}?uploadType=media`, { method: "PATCH", headers: { "Content-Type": body.type }, body });
      return;
    }
    const boundary = `mmt${Math.random().toString(36).slice(2)}`;
    const meta = JSON.stringify({ name, parents: [parent] });
    const multipart = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n`,
      `--${boundary}\r\nContent-Type: ${body.type || "application/octet-stream"}\r\n\r\n`,
      body,
      `\r\n--${boundary}--`,
    ]);
    await this.request(`${UPLOAD}?uploadType=multipart`, {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
      body: multipart,
    });
  }

  async listMaps(): Promise<DriveFolderRef[]> {
    const files = await this.list(`${quote(await this.root())} in parents and mimeType='${FOLDER}'`);
    return files.map((f) => ({ id: f.id, folder: f.name })).sort((a, b) => a.folder.localeCompare(b.folder));
  }

  async findMapFolder(folder: string) {
    return this.find(await this.root(), folder, true);
  }

  async createMapFolder(folder: string) {
    return (await this.findMapFolder(folder)) ?? this.mkdir(await this.root(), folder);
  }

  async readMap(folderId: string) {
    const id = await this.find(folderId, MAP_FILE);
    return id ? this.readFile(id) : null;
  }

  async writeMap(folderId: string, text: string) {
    await this.upload(folderId, MAP_FILE, new Blob([text], { type: "application/json" }));
  }

  async listImages(folderId: string) {
    const dir = await this.find(folderId, IMAGES, true);
    return dir ? (await this.list(`${quote(dir)} in parents`)).map((f) => f.name).sort() : [];
  }

  private async imageId(folderId: string, name: string): Promise<string | null> {
    const dir = await this.find(folderId, IMAGES, true);
    return dir ? this.find(dir, name) : null;
  }

  async readImage(folderId: string, name: string) {
    const id = await this.imageId(folderId, name);
    if (!id) throw new Error(`image ${name} not found on Drive`);
    return (await this.request(`${API}/${id}?alt=media`)).blob();
  }

  async writeImage(folderId: string, name: string, blob: Blob) {
    const dir = (await this.find(folderId, IMAGES, true)) ?? (await this.mkdir(folderId, IMAGES));
    await this.upload(dir, name, blob);
  }

  async deleteImage(folderId: string, name: string) {
    const id = await this.imageId(folderId, name);
    if (id) await this.request(`${API}/${id}`, { method: "DELETE" });
  }

  async deleteFolder(folderId: string) {
    await this.request(`${API}/${folderId}`, { method: "DELETE" });
  }

  async readFile(fileId: string) {
    return (await this.request(`${API}/${fileId}?alt=media`)).text();
  }
}
