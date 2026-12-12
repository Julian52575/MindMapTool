/** A map folder under MindMapTool/ on Drive. */
export interface DriveFolderRef {
  id: string;
  folder: string;
}

/**
 * Everything the app needs from Google Drive (D37). The real client talks to
 * the REST API; tests use the in-memory fake.
 */
export interface DriveClient {
  listMaps(): Promise<DriveFolderRef[]>;
  findMapFolder(folder: string): Promise<string | null>;
  createMapFolder(folder: string): Promise<string>;
  readMap(folderId: string): Promise<string | null>;
  writeMap(folderId: string, text: string): Promise<void>;
  listImages(folderId: string): Promise<string[]>;
  readImage(folderId: string, name: string): Promise<Blob>;
  writeImage(folderId: string, name: string, blob: Blob): Promise<void>;
  deleteImage(folderId: string, name: string): Promise<void>;
  deleteFolder(folderId: string): Promise<void>;
  /** Reads a file picked with the Google Picker (D5). */
  readFile(fileId: string): Promise<string>;
}

export class DriveAuthError extends Error {
  constructor() {
    super("Google Drive access expired");
  }
}

interface FakeFolder {
  folder: string;
  map: string | null;
  images: Map<string, Blob>;
}

/** An in-memory Drive for tests (D37). `onCall` lets tests observe or fail requests. */
export class FakeDriveClient implements DriveClient {
  folders = new Map<string, FakeFolder>();
  files = new Map<string, string>();
  calls: string[] = [];
  failWith: Error | null = null;
  private next = 1;

  private touch(call: string) {
    this.calls.push(call);
    if (this.failWith) throw this.failWith;
  }

  private get(id: string): FakeFolder {
    const f = this.folders.get(id);
    if (!f) throw new Error(`no folder ${id}`);
    return f;
  }

  async listMaps() {
    this.touch("listMaps");
    return [...this.folders].map(([id, f]) => ({ id, folder: f.folder })).sort((a, b) => a.folder.localeCompare(b.folder));
  }

  async findMapFolder(folder: string) {
    this.touch(`findMapFolder ${folder}`);
    return [...this.folders].find(([, f]) => f.folder === folder)?.[0] ?? null;
  }

  async createMapFolder(folder: string) {
    this.touch(`createMapFolder ${folder}`);
    const id = `f${this.next++}`;
    this.folders.set(id, { folder, map: null, images: new Map() });
    return id;
  }

  async readMap(id: string) {
    this.touch(`readMap ${id}`);
    return this.get(id).map;
  }

  async writeMap(id: string, text: string) {
    this.touch(`writeMap ${id}`);
    this.get(id).map = text;
  }

  async listImages(id: string) {
    this.touch(`listImages ${id}`);
    return [...this.get(id).images.keys()].sort();
  }

  async readImage(id: string, name: string) {
    this.touch(`readImage ${id} ${name}`);
    const blob = this.get(id).images.get(name);
    if (!blob) throw new Error(`no image ${name}`);
    return blob;
  }

  async writeImage(id: string, name: string, blob: Blob) {
    this.touch(`writeImage ${id} ${name}`);
    this.get(id).images.set(name, blob);
  }

  async deleteImage(id: string, name: string) {
    this.touch(`deleteImage ${id} ${name}`);
    this.get(id).images.delete(name);
  }

  async deleteFolder(id: string) {
    this.touch(`deleteFolder ${id}`);
    this.folders.delete(id);
  }

  async readFile(fileId: string) {
    this.touch(`readFile ${fileId}`);
    const text = this.files.get(fileId);
    if (text === undefined) throw new Error(`no file ${fileId}`);
    return text;
  }
}
