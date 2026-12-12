import type { MapRecord } from "./record";

const STORE = "maps";

export interface MapCache {
  get(folder: string): Promise<MapRecord | null>;
  put(record: MapRecord): Promise<void>;
  delete(folder: string): Promise<void>;
  list(): Promise<string[]>;
  clear(): Promise<void>;
}

function promisify<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** The IndexedDB cache the app works from, signed in or not (D6, D12). */
export function openCache(name = "mindmaptool", factory: IDBFactory = indexedDB): MapCache {
  let db: Promise<IDBDatabase> | null = null;
  const open = () =>
    (db ??= new Promise((resolve, reject) => {
      const req = factory.open(name, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "folder" });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
  const run = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> =>
    promisify(fn((await open()).transaction(STORE, mode).objectStore(STORE)));

  return {
    get: async (folder) => (await run<MapRecord | undefined>("readonly", (s) => s.get(folder))) ?? null,
    put: async (record) => void (await run("readwrite", (s) => s.put(record))),
    delete: async (folder) => void (await run("readwrite", (s) => s.delete(folder))),
    list: async () => ((await run("readonly", (s) => s.getAllKeys())) as string[]).sort(),
    clear: async () => void (await run("readwrite", (s) => s.clear())),
  };
}

/** A cache in memory, for tests and when IndexedDB is unavailable. */
export function memoryCache(): MapCache {
  const data = new Map<string, MapRecord>();
  return {
    get: async (f) => (data.has(f) ? structuredClone(data.get(f) as MapRecord) : null),
    put: async (r) => void data.set(r.folder, structuredClone(r)),
    delete: async (f) => void data.delete(f),
    list: async () => [...data.keys()].sort(),
    clear: async () => data.clear(),
  };
}
