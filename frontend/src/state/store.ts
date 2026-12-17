import { createStore } from "zustand/vanilla";
import type { AuthProvider } from "../google/auth";
import { wouldCycle } from "../model/cycles";
import { folderNameFor } from "../model/folder";
import type { HistoryEntry, History } from "../model/history";
import { emptyHistory, recordOrMerge, redo as redoHistory, undo as undoHistory } from "../model/history";
import { collectIds, newId } from "../model/ids";
import { parseMap } from "../model/schema";
import { emptyTopic, findNode, insertChild, pointers } from "../model/tree";
import type { MindMap } from "../model/types";
import { PALETTE } from "../model/types";
import type { Selection } from "../render/navigation";
import type { MapCache } from "../storage/cache";
import type { DriveClient, DriveFolderRef } from "../storage/drive";
import type { MapRecord } from "../storage/record";
import type { Settings } from "../storage/settings";
import { loadSettings, saveSettings } from "../storage/settings";
import { bumpVersion, keepMine, keepTheirs, pruneImages, pullFromDrive, pushToDrive } from "../storage/sync";

export type AuthStatus = "unavailable" | "signedOut" | "signingIn" | "signedIn";
export type SyncStatus = "idle" | "saving" | "saved" | "local" | "error";

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  resolve: (ok: boolean) => void;
}

export interface Conflict {
  folder: string;
  local: MindMap;
  remote: MindMap;
}

export interface AppState {
  settings: Settings;
  auth: AuthStatus;
  authError: string | null;
  online: boolean;
  /** Map folders in the local cache. */
  cached: string[];
  /** Map folders on Drive, when signed in. */
  driveMaps: DriveFolderRef[];
  /** The active map and the sub-maps it references; other tabs are not loaded (D18). */
  maps: Record<string, MapRecord>;
  /** Folders with edits not yet saved by autosave. */
  dirty: string[];
  selection: Selection | null;
  history: History;
  sync: SyncStatus;
  syncError: string | null;
  /** When edits last reached the cache or Drive, in ms since the epoch. */
  lastSaved: number | null;
  conflict: Conflict | null;
  confirm: ConfirmRequest | null;
  /** Polite announcements for screen readers and the status line. */
  message: string;
}

export interface AppDeps {
  cache: MapCache;
  auth: AuthProvider | null;
  storage?: Pick<Storage, "getItem" | "setItem">;
  language?: () => string;
  online?: () => boolean;
}

export type AppStore = ReturnType<typeof createAppStore>;

export function createAppStore(deps: AppDeps) {
  const storage = deps.storage ?? localStorage;
  const language = deps.language ?? (() => navigator.language || "en");
  let drive: DriveClient | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const store = createStore<AppState>(() => ({
    settings: loadSettings(storage),
    auth: deps.auth ? "signedOut" : "unavailable",
    authError: null,
    online: deps.online?.() ?? true,
    cached: [],
    driveMaps: [],
    maps: {},
    dirty: [],
    selection: null,
    history: emptyHistory(),
    sync: "idle",
    syncError: null,
    lastSaved: null,
    conflict: null,
    confirm: null,
    message: "",
  }));
  const get = store.getState;
  const set = store.setState;

  const announce = (message: string) => set({ message });

  function setSettings(patch: Partial<Settings>) {
    const settings = { ...get().settings, ...patch };
    saveSettings(settings, storage);
    set({ settings });
  }

  function confirm(req: Omit<ConfirmRequest, "resolve">): Promise<boolean> {
    return new Promise((resolve) =>
      set({
        confirm: {
          ...req,
          resolve: (ok) => {
            set({ confirm: null });
            resolve(ok);
          },
        },
      }),
    );
  }

  async function refreshCached() {
    set({ cached: await deps.cache.list() });
  }

  async function putRecord(r: MapRecord) {
    await deps.cache.put(r);
    if (get().maps[r.folder]) set({ maps: { ...get().maps, [r.folder]: r } });
  }

  /** From the cache, else from Drive. */
  async function fetchRecord(folder: string): Promise<MapRecord | null> {
    const cached = await deps.cache.get(folder);
    if (cached) return cached;
    if (!drive || !get().online) return null;
    try {
      const id = get().driveMaps.find((m) => m.folder === folder)?.id ?? (await drive.findMapFolder(folder));
      const pulled = id ? await pullFromDrive(drive, id, folder) : null;
      if (pulled) {
        await deps.cache.put(pulled);
        await refreshCached();
      }
      return pulled;
    } catch (e) {
      set({ sync: "error", syncError: (e as Error).message });
      return null;
    }
  }

  /** The map and every sub-map it reaches, each once (D39). */
  async function loadTree(folder: string): Promise<Record<string, MapRecord>> {
    const out: Record<string, MapRecord> = {};
    const queue = [folder];
    while (queue.length) {
      const f = queue.shift() as string;
      if (f in out) continue;
      const r = get().maps[f] ?? (await fetchRecord(f));
      if (!r) continue;
      out[f] = r;
      for (const p of pointers(r.map.root)) queue.push(p.subMap.folder);
    }
    return out;
  }

  async function activate(folder: string | null) {
    await flush();
    const tabs = get().settings.openTabs;
    setSettings({ activeTab: folder, openTabs: folder && !tabs.includes(folder) ? [...tabs, folder] : tabs });
    set({ maps: folder ? await loadTree(folder) : {}, selection: null, history: emptyHistory() });
    const active = folder ? get().maps[folder] : null;
    if (active) set({ selection: { kind: "node", key: `${folder}/${active.map.root.id}` } });
  }

  function scheduleAutosave() {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      void flush();
    }, get().settings.autosaveMinutes * 60_000);
  }

  /** Applies edits to one or more loaded maps as a single undoable action. */
  function commit(label: string, changes: { folder: string; after: MindMap }[], coalesce?: string) {
    const maps = { ...get().maps };
    const entry: HistoryEntry = { label, coalesce, changes: [] };
    for (const { folder, after } of changes) {
      const r = maps[folder];
      if (!r) continue;
      entry.changes.push({ folder, before: r.map, after });
      maps[folder] = { ...r, map: after };
    }
    if (!entry.changes.length) return;
    applyMaps(maps, entry.changes.map((c) => c.folder));
    set({ history: recordOrMerge(get().history, entry) });
  }

  function applyMaps(maps: Record<string, MapRecord>, folders: string[]) {
    set({ maps, dirty: [...new Set([...get().dirty, ...folders])] });
    // The cache always has the latest edit; Drive gets it on autosave (D6).
    for (const f of folders) void deps.cache.put(maps[f]);
    scheduleAutosave();
  }

  function replay(entry: HistoryEntry, side: "before" | "after") {
    const maps = { ...get().maps };
    const folders: string[] = [];
    for (const c of entry.changes)
      if (maps[c.folder]) {
        maps[c.folder] = { ...maps[c.folder], map: c[side] };
        folders.push(c.folder);
      }
    applyMaps(maps, folders);
    const sel = get().selection;
    if (sel && sel.kind !== "link") {
      const [folder, id] = [sel.key.slice(0, sel.key.indexOf("/")), sel.key.slice(sel.key.indexOf("/") + 1)];
      if (!maps[folder] || !findNode(maps[folder].map.root, id)) {
        const active = get().settings.activeTab;
        set({ selection: active && maps[active] ? { kind: "node", key: `${active}/${maps[active].map.root.id}` } : null });
      }
    }
    announce(`${side === "before" ? "Undone" : "Redone"}: ${entry.label}`);
  }

  /** Saves every edited map: version + 1 (D30), unused images dropped (D25), then Drive if possible. */
  async function flush() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    const dirty = get().dirty;
    if (!dirty.length) return;
    set({ dirty: [] });
    for (const folder of dirty) {
      const r = get().maps[folder];
      if (!r) continue;
      await putRecord(pruneImages({ ...r, map: bumpVersion(r.map), pendingSync: true }));
    }
    await syncPending();
  }

  let syncChain: Promise<void> = Promise.resolve();
  /** Runs one sync at a time: overlapping pushes would race on the version counter. */
  function syncPending(): Promise<void> {
    syncChain = syncChain.then(syncNow);
    return syncChain;
  }

  /** Pushes every cached map with unsynced changes, loaded or not (D15). */
  async function syncNow() {
    if (!drive || !get().online) {
      set({ sync: "local", lastSaved: Date.now() });
      return;
    }
    set({ sync: "saving", syncError: null });
    try {
      for (const folder of await deps.cache.list()) {
        const r = get().maps[folder] ?? (await deps.cache.get(folder));
        if (!r?.pendingSync) continue;
        const res = await pushToDrive(drive, r);
        if (res.kind === "conflict") {
          await putRecord(res.record);
          set({ conflict: { folder, local: res.record.map, remote: res.remote }, sync: "idle" });
          return;
        }
        await putRecord(res.record);
      }
      set({ sync: "saved", lastSaved: Date.now(), driveMaps: await drive.listMaps() });
    } catch (e) {
      set({ sync: "error", syncError: (e as Error).message });
    }
  }

  async function addRecord(r: MapRecord) {
    await deps.cache.put(r);
    await refreshCached();
  }

  const actions = {
    store,
    setSettings,
    confirm,
    announce,

    async init() {
      await refreshCached();
      const { openTabs, activeTab } = get().settings;
      const cached = new Set(get().cached);
      const tabs = openTabs.filter((t) => cached.has(t));
      setSettings({ openTabs: tabs, activeTab: activeTab && tabs.includes(activeTab) ? activeTab : (tabs[0] ?? null) });
      await activate(get().settings.activeTab);
      const resumed = deps.auth?.resume() ?? null;
      if (resumed) {
        drive = resumed;
        set({ auth: "signedIn" });
        await syncPending();
      }
    },

    async signIn() {
      if (!deps.auth) return;
      set({ auth: "signingIn", authError: null });
      try {
        drive = await deps.auth.signIn();
      } catch (e) {
        drive = null;
        set({ auth: "signedOut", authError: (e as Error).message });
        return;
      }
      set({ auth: "signedIn" });
      announce("Connected to Google Drive");
      // syncPending also refreshes the Drive listing; a failure there is a sync error, not a sign-in one.
      await syncPending();
    },

    signOut() {
      deps.auth?.signOut();
      drive = null;
      set({ auth: "signedOut", driveMaps: [], sync: "idle" });
      announce("Disconnected from Google Drive");
    },

    async setOnline(online: boolean) {
      set({ online });
      if (online) await syncPending();
    },

    async newMap(name: string) {
      const display = name.trim() || "Untitled";
      const folder = folderNameFor(display, [...get().cached, ...get().driveMaps.map((m) => m.folder)]);
      // The main node starts with a random palette colour; its branches inherit it.
      const root = { ...emptyTopic(newId(new Set()), display), colour: PALETTE[Math.floor(Math.random() * PALETTE.length)] };
      const map: MindMap = { schema: 1, version: 0, updatedAt: new Date().toISOString(), name: display, language: language(), root };
      await addRecord({ folder, map, images: {}, pendingSync: true });
      await activate(folder);
      announce(`Created ${display}`);
      void syncPending();
      return folder;
    },

    activate,

    async closeTab(folder: string) {
      const tabs = get().settings.openTabs.filter((t) => t !== folder);
      if (get().settings.activeTab === folder) {
        await flush();
        setSettings({ openTabs: tabs });
        await activate(tabs[tabs.length - 1] ?? null);
      } else setSettings({ openTabs: tabs });
    },

    async openFromDrive(ref: DriveFolderRef) {
      if (!(await deps.cache.get(ref.folder)) && drive) {
        const r = await pullFromDrive(drive, ref.id, ref.folder);
        if (!r) {
          announce(`${ref.folder} has no readable map.json`);
          return;
        }
        await addRecord(r);
      }
      await activate(ref.folder);
    },

    commit,

    undo() {
      const u = undoHistory(get().history);
      if (!u) return;
      set({ history: u.history });
      replay(u.entry, "before");
    },

    redo() {
      const r = redoHistory(get().history);
      if (!r) return;
      set({ history: r.history });
      replay(r.entry, "after");
    },

    select(selection: Selection | null) {
      set({ selection });
    },

    flush,

    /** The "Save now" button: saves edits, and pushes anything still waiting for Drive. */
    async saveNow() {
      if (get().dirty.length) await flush();
      else await syncPending();
    },

    async addImage(folder: string, name: string, image: MapRecord["images"][string]) {
      const r = get().maps[folder];
      if (!r) return;
      // Image bytes are not undone; an unreferenced image is dropped at the next save.
      const next = { ...r, images: { ...r.images, [name]: image } };
      set({ maps: { ...get().maps, [folder]: next } });
      await deps.cache.put(next);
    },

    /** Links an existing map as a sub-map of `parentId`, unless it would close a loop (D22). */
    async linkSubMap(folder: string, parentId: string, target: string): Promise<boolean> {
      const tree = await loadTree(target);
      const lookup = (f: string) => (f === folder ? get().maps[folder]?.map : tree[f]?.map) ?? null;
      if (wouldCycle(folder, target, lookup)) {
        announce(`${target} cannot be linked here: it would contain this map`);
        return false;
      }
      const r = get().maps[folder];
      if (!r) return false;
      const id = newId(collectIds(r.map.root));
      set({ maps: { ...tree, ...get().maps } });
      commit("Link sub-map", [{ folder, after: { ...r.map, root: insertChild(r.map.root, parentId, { id, subMap: { folder: target, visible: true } }) } }]);
      set({ selection: { kind: "node", key: `${folder}/${id}` } });
      return true;
    },

    /** Brings maps in from a zip, a local folder or the Picker; asks before replacing (D12, D14). */
    async importRecords(records: MapRecord[]): Promise<string[]> {
      const imported: string[] = [];
      for (const r of records) {
        if (get().cached.includes(r.folder)) {
          const ok = await confirm({
            title: "Replace map?",
            message: `A map stored as “${r.folder}” already exists on this device. Replace it with the imported one?`,
            confirmLabel: "Replace",
            danger: true,
          });
          if (!ok) continue;
        }
        await addRecord(r);
        imported.push(r.folder);
      }
      if (imported.length) {
        await flush();
        // Loaded copies of replaced maps are stale now.
        set({ maps: {} });
        await activate(imported[0]);
        announce(`Imported ${imported.join(", ")}`);
        void syncPending();
      }
      return imported;
    },

    async importFromPicker() {
      if (!deps.auth || !drive) return;
      const fileId = await deps.auth.pickMapFile();
      if (!fileId) return;
      const parsed = parseMap(await drive.readFile(fileId));
      if (!parsed.ok) {
        announce("The picked file is not a valid map.json");
        return;
      }
      const folder = folderNameFor(parsed.map.name, [...get().cached, ...get().driveMaps.map((m) => m.folder)]);
      await actions.importRecords([{ folder, map: parsed.map, images: {}, pendingSync: true }]);
    },

    /** Deletes a whole map folder, locally and on Drive. Sub-map nodes pointing at it stay, marked missing. */
    async deleteMap(folder: string) {
      const ok = await confirm({
        title: "Delete map?",
        message: `“${folder}” will be deleted from this device${drive ? " and from Google Drive" : ""}. This cannot be undone.`,
        confirmLabel: "Delete",
        danger: true,
      });
      if (!ok) return;
      const r = await deps.cache.get(folder);
      const driveId = r?.driveFolderId ?? get().driveMaps.find((m) => m.folder === folder)?.id;
      if (drive && driveId) {
        try {
          await drive.deleteFolder(driveId);
        } catch (e) {
          set({ sync: "error", syncError: (e as Error).message });
          return;
        }
      }
      await deps.cache.delete(folder);
      set({ dirty: get().dirty.filter((d) => d !== folder) });
      await refreshCached();
      if (drive) set({ driveMaps: get().driveMaps.filter((m) => m.folder !== folder) });
      const tabs = get().settings.openTabs.filter((t) => t !== folder);
      setSettings({ openTabs: tabs });
      if (get().settings.activeTab === folder || get().maps[folder]) {
        set({ maps: {}, dirty: [] });
        await activate(tabs.includes(get().settings.activeTab ?? "") ? get().settings.activeTab : (tabs[0] ?? null));
      }
      announce(`Deleted ${folder}`);
    },

    async resolveConflict(choice: "mine" | "theirs") {
      const c = get().conflict;
      if (!c || !drive) return;
      set({ conflict: null });
      const r = get().maps[c.folder] ?? (await deps.cache.get(c.folder));
      if (!r) return;
      try {
        const next = choice === "mine" ? await keepMine(drive, r, c.remote) : await keepTheirs(drive, r, c.remote);
        await putRecord(next);
        if (choice === "theirs") set({ history: emptyHistory() });
        announce(choice === "mine" ? "Kept this device's version" : "Kept the version from Google Drive");
        await syncPending();
      } catch (e) {
        set({ sync: "error", syncError: (e as Error).message });
      }
    },

    /** Records for export: the map and every sub-map it reaches (D32). */
    async exportTree(folder: string): Promise<Record<string, MapRecord>> {
      await flush();
      return loadTree(folder);
    },

    async clearCache() {
      const ok = await confirm({
        title: "Clear local cache?",
        message: "Every map stored on this device will be removed. Maps not saved to Google Drive or exported are lost.",
        confirmLabel: "Clear cache",
        danger: true,
      });
      if (!ok) return;
      if (timer) clearTimeout(timer);
      timer = null;
      await deps.cache.clear();
      setSettings({ openTabs: [], activeTab: null });
      set({ maps: {}, dirty: [], selection: null, history: emptyHistory(), cached: [] });
      announce("Local cache cleared");
    },
  };
  return actions;
}

export type AppActions = ReturnType<typeof createAppStore>;
