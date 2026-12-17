import { serializeMap } from "../model/schema";
import { FakeAuth, makeApp, mindMap, record, topic } from "../test/harness";

async function ready(opts: Parameters<typeof makeApp>[0] = {}) {
  const made = makeApp(opts);
  await made.seed;
  await made.app.init();
  return made;
}

const state = (m: Awaited<ReturnType<typeof ready>>) => m.app.store.getState();

/** Auto-confirms (or refuses) the next confirm dialog. */
function answer(m: Awaited<ReturnType<typeof ready>>, ok: boolean) {
  const unsub = m.app.store.subscribe((s) => {
    if (s.confirm) {
      unsub();
      s.confirm.resolve(ok);
    }
  });
}

describe("app store", () => {
  it("creates a map with a folder name, the browser language and a selected root", async () => {
    const m = await ready();
    const folder = await m.app.newMap("Calvin cycle");
    expect(folder).toBe("Calvin-cycle");
    const s = state(m);
    expect(s.settings).toMatchObject({ openTabs: ["Calvin-cycle"], activeTab: "Calvin-cycle" });
    expect(s.maps[folder].map).toMatchObject({ name: "Calvin cycle", language: "en-GB", version: 0 });
    expect(s.selection).toEqual({ kind: "node", key: `${folder}/${s.maps[folder].map.root.id}` });
    expect(await m.cache.list()).toEqual(["Calvin-cycle"]);
    expect(await m.app.newMap("Calvin cycle")).toBe("Calvin-cycle-2");
  });

  it("restores open tabs on start, dropping missing ones", async () => {
    const m = await ready({ records: [record("A", mindMap(topic("a", "A")))], settings: { openTabs: ["Gone", "A"], activeTab: "Gone" } });
    expect(state(m).settings).toMatchObject({ openTabs: ["A"], activeTab: "A" });
    expect(Object.keys(state(m).maps)).toEqual(["A"]);
  });

  it("commits edits, caches them at once, and undoes and redoes them", async () => {
    const m = await ready({ records: [record("A", mindMap(topic("a", "A")))], settings: { openTabs: ["A"], activeTab: "A" } });
    const map = state(m).maps.A.map;
    m.app.commit("Rename", [{ folder: "A", after: { ...map, root: { ...map.root, title: "B" } } }]);
    expect(state(m).dirty).toEqual(["A"]);
    await Promise.resolve();
    expect((await m.cache.get("A"))?.map.root.title).toBe("B");
    m.app.undo();
    expect(state(m).maps.A.map.root.title).toBe("A");
    m.app.redo();
    expect(state(m).maps.A.map.root.title).toBe("B");
    expect(state(m).message).toBe("Redone: Rename");
    m.app.undo();
    m.app.undo();
    m.app.redo();
    m.app.redo();
    expect(state(m).history.past).toHaveLength(1);
    m.app.commit("noop", [{ folder: "Unknown", after: map }]);
    expect(state(m).history.past).toHaveLength(1);
  });

  it("moves the selection to the root when undo removes the selected node", async () => {
    const m = await ready({ records: [record("A", mindMap(topic("a", "A")))], settings: { openTabs: ["A"], activeTab: "A" } });
    const map = state(m).maps.A.map;
    m.app.commit("Add", [{ folder: "A", after: { ...map, root: topic("a", "A", [topic("k", "K")]) } }]);
    m.app.select({ kind: "node", key: "A/k" });
    m.app.undo();
    expect(state(m).selection).toEqual({ kind: "node", key: "A/a" });
  });

  it("saves locally with a version bump when signed out", async () => {
    const m = await ready({ records: [record("A", mindMap(topic("a", "A"), { version: 4 }))], settings: { openTabs: ["A"], activeTab: "A" } });
    const map = state(m).maps.A.map;
    m.app.commit("Edit", [{ folder: "A", after: { ...map, root: { ...map.root, note: "x" } } }]);
    await m.app.flush();
    expect(state(m)).toMatchObject({ sync: "local", dirty: [] });
    expect(await m.cache.get("A")).toMatchObject({ pendingSync: true, map: { version: 5 } });
    await m.app.flush();
    expect((await m.cache.get("A"))?.map.version).toBe(5);
  });

  it("autosaves after the configured delay", async () => {
    vi.useFakeTimers();
    try {
      const m = await ready({ records: [record("A", mindMap(topic("a", "A")))], settings: { openTabs: ["A"], activeTab: "A", autosaveMinutes: 2 } });
      const map = state(m).maps.A.map;
      m.app.commit("Edit", [{ folder: "A", after: { ...map, name: "Z" } }]);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(state(m).dirty).toEqual(["A"]);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(state(m).dirty).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("reconnects on startup from a connection kept across a reload (D84)", async () => {
    const auth = new FakeAuth();
    auth.resumable = true;
    const m = await ready({ auth, records: [record("A", mindMap(topic("a", "A")), { pendingSync: true })] });
    expect(state(m)).toMatchObject({ auth: "signedIn", sync: "saved" });
    expect((await ready()).app.store.getState().auth).toBe("signedOut");
  });

  it("syncs to Drive on sign-in, including maps that are not open (D15)", async () => {
    const m = await ready({ records: [record("A", mindMap(topic("a", "A")), { pendingSync: true }), record("B", mindMap(topic("b", "B")), { pendingSync: true })] });
    await m.app.signIn();
    const drive = (m.auth as FakeAuth).drive;
    expect(state(m)).toMatchObject({ auth: "signedIn", sync: "saved" });
    expect(state(m).driveMaps.map((d) => d.folder)).toEqual(["A", "B"]);
    expect(await m.cache.get("B")).toMatchObject({ pendingSync: false, syncedVersion: 1 });
    expect(drive.calls.filter((c) => c.startsWith("writeMap"))).toHaveLength(2);
    m.app.signOut();
    expect(state(m)).toMatchObject({ auth: "signedOut", driveMaps: [] });
    expect((m.auth as FakeAuth).signedOut).toBe(true);
  });

  it("pushes a new map to Drive at once, and Save now syncs what is pending", async () => {
    const m = await ready();
    await m.app.signIn();
    await m.app.newMap("Fresh");
    await vi.waitFor(async () => expect(await (m.auth as FakeAuth).drive.findMapFolder("Fresh")).not.toBeNull());
    (m.auth as FakeAuth).drive.calls = [];
    await m.app.saveNow();
    expect((m.auth as FakeAuth).drive.calls).toContain("listMaps");
  });

  it("reports sign-in and sync failures", async () => {
    const auth = new FakeAuth();
    auth.fail = new Error("popup closed");
    const m = await ready({ auth });
    await m.app.signIn();
    expect(state(m)).toMatchObject({ auth: "signedOut", authError: "popup closed" });
    auth.fail = null;
    await m.app.newMap("X");
    auth.drive.failWith = new Error("quota");
    await m.app.signIn();
    expect(state(m)).toMatchObject({ sync: "error", syncError: "quota" });
  });

  it("waits for the connection to come back before syncing", async () => {
    const m = await ready({ online: false });
    await m.app.signIn();
    await m.app.newMap("X");
    m.app.commit("e", [{ folder: "X", after: { ...state(m).maps.X.map, name: "Y" } }]);
    await m.app.flush();
    expect(state(m).sync).toBe("local");
    await m.app.setOnline(true);
    expect(state(m).sync).toBe("saved");
    expect(await (m.auth as FakeAuth).drive.listMaps()).toHaveLength(1);
  });

  it("asks which version to keep on a conflict, and applies the answer", async () => {
    const auth = new FakeAuth();
    const id = await auth.drive.createMapFolder("A");
    await auth.drive.writeMap(id, serializeMap(mindMap(topic("a", "Theirs"), { version: 9 })));
    const m = await ready({ auth, records: [record("A", mindMap(topic("a", "Mine"), { version: 3 }), { driveFolderId: id, syncedVersion: 2, pendingSync: true })], settings: { openTabs: ["A"], activeTab: "A" } });
    await m.app.signIn();
    expect(state(m).conflict).toMatchObject({ folder: "A", remote: { version: 9 }, local: { version: 3 } });
    await m.app.resolveConflict("mine");
    expect(state(m).conflict).toBeNull();
    expect(await auth.drive.readMap(id)).toContain("Mine");
    expect(state(m).maps.A).toMatchObject({ syncedVersion: 10, pendingSync: false });

    await auth.drive.writeMap(id, serializeMap(mindMap(topic("a", "Again"), { version: 20 })));
    m.app.commit("e", [{ folder: "A", after: { ...state(m).maps.A.map, name: "n" } }]);
    await m.app.flush();
    expect(state(m).conflict?.remote.version).toBe(20);
    await m.app.resolveConflict("theirs");
    expect(state(m).maps.A.map.root.title).toBe("Again");
    expect(state(m).history.past).toEqual([]);
  });

  it("loads sub-maps with the active map, from the cache or from Drive", async () => {
    const auth = new FakeAuth();
    const id = await auth.drive.createMapFolder("FromDrive");
    await auth.drive.writeMap(id, serializeMap(mindMap(topic("d", "Drive map"))));
    const host = mindMap(topic("h", "Host", [{ id: "p1", subMap: { folder: "Sub", visible: true } }, { id: "p2", subMap: { folder: "FromDrive", visible: false } }, { id: "p3", subMap: { folder: "Nowhere", visible: true } }]));
    const m = await ready({ auth, records: [record("Host", host), record("Sub", mindMap(topic("s", "Sub")))] });
    await m.app.signIn();
    await m.app.activate("Host");
    expect(Object.keys(state(m).maps).sort()).toEqual(["FromDrive", "Host", "Sub"]);
    expect(state(m).cached).toContain("FromDrive");
  });

  it("opens maps from Drive and closes tabs", async () => {
    const auth = new FakeAuth();
    const id = await auth.drive.createMapFolder("D");
    await auth.drive.writeMap(id, serializeMap(mindMap(topic("d", "D"))));
    const empty = await auth.drive.createMapFolder("Empty");
    const m = await ready({ auth, records: [record("A", mindMap(topic("a", "A")))] });
    await m.app.signIn();
    await m.app.activate("A");
    await m.app.openFromDrive({ id, folder: "D" });
    expect(state(m).settings).toMatchObject({ openTabs: ["A", "D"], activeTab: "D" });
    await m.app.openFromDrive({ id: empty, folder: "Empty" });
    expect(state(m).message).toBe("Empty has no readable map.json");
    await m.app.closeTab("A");
    expect(state(m).settings).toMatchObject({ openTabs: ["D"], activeTab: "D" });
    await m.app.closeTab("D");
    expect(state(m).settings).toMatchObject({ openTabs: [], activeTab: null });
    expect(state(m).maps).toEqual({});
  });

  it("links sub-maps but refuses loops (D22)", async () => {
    const a = mindMap(topic("a", "A"));
    const b = mindMap(topic("b", "B", [{ id: "pa", subMap: { folder: "A", visible: false } }]));
    const m = await ready({ records: [record("A", a), record("B", b), record("C", mindMap(topic("c", "C")))], settings: { openTabs: ["A"], activeTab: "A" } });
    expect(await m.app.linkSubMap("A", "a", "B")).toBe(false);
    expect(state(m).message).toMatch(/cannot be linked/);
    expect(await m.app.linkSubMap("A", "a", "C")).toBe(true);
    const root = state(m).maps.A.map.root;
    expect(root.children[0]).toMatchObject({ subMap: { folder: "C", visible: true } });
    expect(state(m).maps.C).toBeDefined();
    expect(await m.app.linkSubMap("Nope", "a", "C")).toBe(false);
  });

  it("imports records, asking before replacing", async () => {
    const m = await ready({ records: [record("A", mindMap(topic("a", "Old")))] });
    answer(m, false);
    expect(await m.app.importRecords([record("A", mindMap(topic("a", "New")))])).toEqual([]);
    answer(m, true);
    expect(await m.app.importRecords([record("A", mindMap(topic("a", "New"))), record("B", mindMap(topic("b", "B")))])).toEqual(["A", "B"]);
    expect(state(m).maps.A.map.root.title).toBe("New");
    expect(state(m).settings.activeTab).toBe("A");
  });

  it("imports a picked Drive file as a new map", async () => {
    const auth = new FakeAuth();
    auth.drive.files.set("file1", serializeMap(mindMap(topic("x", "Picked"))));
    auth.drive.files.set("bad", "nope");
    const m = await ready({ auth });
    await m.app.importFromPicker();
    expect(state(m).cached).toEqual([]);
    await m.app.signIn();
    auth.picked = "bad";
    await m.app.importFromPicker();
    expect(state(m).message).toMatch(/not a valid map/);
    auth.picked = "file1";
    await m.app.importFromPicker();
    expect(state(m).settings.activeTab).toBe("Picked");
  });

  it("deletes a map locally and on Drive after confirmation", async () => {
    const auth = new FakeAuth();
    const m = await ready({ auth, records: [record("A", mindMap(topic("a", "A")), { pendingSync: true }), record("B", mindMap(topic("b", "B")), { pendingSync: true })], settings: { openTabs: ["A", "B"], activeTab: "A" } });
    await m.app.signIn();
    expect(await auth.drive.findMapFolder("A")).not.toBeNull();
    answer(m, false);
    await m.app.deleteMap("A");
    expect(state(m).cached).toEqual(["A", "B"]);
    answer(m, true);
    await m.app.deleteMap("A");
    expect(state(m).cached).toEqual(["B"]);
    expect(state(m).settings).toMatchObject({ openTabs: ["B"], activeTab: "B" });
    expect(await auth.drive.findMapFolder("A")).toBeNull();
    auth.drive.failWith = new Error("forbidden");
    answer(m, true);
    await m.app.deleteMap("B");
    expect(state(m)).toMatchObject({ sync: "error", syncError: "forbidden", cached: ["B"] });
  });

  it("clears the cache after confirmation", async () => {
    const m = await ready({ records: [record("A", mindMap(topic("a", "A")))], settings: { openTabs: ["A"], activeTab: "A" } });
    answer(m, false);
    await m.app.clearCache();
    expect(state(m).cached).toEqual(["A"]);
    answer(m, true);
    await m.app.clearCache();
    expect(state(m)).toMatchObject({ cached: [], maps: {}, settings: { openTabs: [], activeTab: null } });
  });

  it("adds images to a loaded map and exports the whole tree", async () => {
    const m = await ready({ records: [record("A", mindMap(topic("a", "A", [{ id: "p", subMap: { folder: "S", visible: false } }]))), record("S", mindMap(topic("s", "S")))], settings: { openTabs: ["A"], activeTab: "A" } });
    await m.app.addImage("A", "x.webp", { type: "image/webp", data: new ArrayBuffer(1) });
    await m.app.addImage("Nope", "x.webp", { type: "image/webp", data: new ArrayBuffer(1) });
    expect(Object.keys(state(m).maps.A.images)).toEqual(["x.webp"]);
    expect(Object.keys(await m.app.exportTree("A")).sort()).toEqual(["A", "S"]);
  });

  it("works without a Google client", async () => {
    const m = await ready({ auth: null });
    expect(state(m).auth).toBe("unavailable");
    await m.app.signIn();
    expect(state(m).auth).toBe("unavailable");
  });

  it("persists settings", async () => {
    const m = await ready();
    m.app.setSettings({ theme: "dark" });
    expect(JSON.parse(m.storage.data.get("mindmaptool.settings") as string).theme).toBe("dark");
  });
});
