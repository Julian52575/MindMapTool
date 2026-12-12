import { DriveAuthError } from "./drive";
import { GoogleDriveClient } from "./googleDrive";

interface File {
  id: string;
  name: string;
  parent: string;
  folder: boolean;
  body: string;
}

/** A tiny model of the Drive REST endpoints the client uses. */
function fakeApi() {
  const files: File[] = [];
  let n = 0;
  const log: string[] = [];
  let expired = false;
  const fetcher = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(String(input));
    const method = init.method ?? "GET";
    const auth = new Headers(init.headers).get("Authorization");
    log.push(`${method} ${url.pathname}`);
    if (expired && auth === "Bearer old") return new Response("", { status: 401 });
    const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200 });
    const id = url.pathname.split("/files/")[1];
    if (url.pathname === "/drive/v3/files" && method === "GET") {
      const q = url.searchParams.get("q") ?? "";
      const parent = /'([^']+)' in parents/.exec(q)?.[1];
      const name = /name='((?:[^'\\]|\\.)*)'/.exec(q)?.[1]?.replace(/\\(.)/g, "$1");
      const wantFolder = q.includes("mimeType='application/vnd.google-apps.folder'") ? true : q.includes("mimeType!=") ? false : null;
      const hits = files.filter((f) => f.parent === parent && (name === undefined || f.name === name) && (wantFolder === null || f.folder === wantFolder));
      return json({ files: hits.map(({ id, name }) => ({ id, name })) });
    }
    if (url.pathname === "/drive/v3/files" && method === "POST") {
      const meta = JSON.parse(String(init.body)) as { name: string; parents: string[] };
      const f = { id: `id${++n}`, name: meta.name, parent: meta.parents[0], folder: true, body: "" };
      files.push(f);
      return json({ id: f.id });
    }
    if (url.pathname === "/upload/drive/v3/files" && method === "POST") {
      const text = await (init.body as Blob).text();
      const meta = JSON.parse(/\r\n\r\n(\{.*?\})\r\n/.exec(text)![1]) as { name: string; parents: string[] };
      const body = text.split("\r\n\r\n")[2].replace(/\r\n--mmt\w+--$/, "");
      files.push({ id: `id${++n}`, name: meta.name, parent: meta.parents[0], folder: false, body });
      return json({});
    }
    const file = files.find((f) => f.id === id);
    if (!file) return new Response("not found", { status: 404 });
    if (method === "PATCH") file.body = await (init.body as Blob).text();
    if (method === "DELETE") files.splice(files.indexOf(file), 1);
    return new Response(file.body, { status: 200 });
  };
  return { files, log, fetcher, expire: () => (expired = true) };
}

describe("GoogleDriveClient", () => {
  it("creates the app folder once and manages map folders", async () => {
    const api = fakeApi();
    const drive = new GoogleDriveClient(async () => "tok", api.fetcher);
    const id = await drive.createMapFolder("Calvin's cycle");
    expect(await drive.createMapFolder("Calvin's cycle")).toBe(id);
    await drive.createMapFolder("A");
    expect((await drive.listMaps()).map((m) => m.folder)).toEqual(["A", "Calvin's cycle"]);
    expect(api.files.filter((f) => f.name === "MindMapTool")).toHaveLength(1);
    expect(await drive.findMapFolder("nope")).toBeNull();
    await drive.deleteFolder(id);
    expect(await drive.findMapFolder("Calvin's cycle")).toBeNull();
  });

  it("writes, updates and reads map.json", async () => {
    const api = fakeApi();
    const drive = new GoogleDriveClient(async () => "tok", api.fetcher);
    const id = await drive.createMapFolder("M");
    expect(await drive.readMap(id)).toBeNull();
    await drive.writeMap(id, '{"v":1}');
    await drive.writeMap(id, '{"v":2}');
    expect(await drive.readMap(id)).toBe('{"v":2}');
    expect(api.files.filter((f) => f.name === "map.json")).toHaveLength(1);
    expect(api.log).toContain(`PATCH /upload/drive/v3/files/${api.files.find((f) => f.name === "map.json")!.id}`);
  });

  it("keeps images in an images/ subfolder", async () => {
    const api = fakeApi();
    const drive = new GoogleDriveClient(async () => "tok", api.fetcher);
    const id = await drive.createMapFolder("M");
    expect(await drive.listImages(id)).toEqual([]);
    await expect(drive.readImage(id, "a.webp")).rejects.toThrow(/not found/);
    await drive.deleteImage(id, "a.webp");
    await drive.writeImage(id, "b.webp", new Blob(["B"], { type: "image/webp" }));
    await drive.writeImage(id, "a.webp", new Blob(["A"], { type: "image/webp" }));
    expect(await drive.listImages(id)).toEqual(["a.webp", "b.webp"]);
    expect(await (await drive.readImage(id, "a.webp")).text()).toBe("A");
    await drive.deleteImage(id, "a.webp");
    expect(await drive.listImages(id)).toEqual(["b.webp"]);
  });

  it("refreshes the token once after a 401, then gives up", async () => {
    const api = fakeApi();
    api.expire();
    const refreshes: boolean[] = [];
    const drive = new GoogleDriveClient(async (refresh) => (refreshes.push(refresh), refresh ? "new" : "old"), api.fetcher);
    await drive.listMaps();
    expect(refreshes.slice(0, 2)).toEqual([false, true]);
    const stuck = new GoogleDriveClient(async () => "old", api.fetcher);
    await expect(stuck.listMaps()).rejects.toBeInstanceOf(DriveAuthError);
  });

  it("reports other HTTP errors and retries the app folder lookup later", async () => {
    let fail = true;
    const api = fakeApi();
    const drive = new GoogleDriveClient(async () => "tok", (input, init) =>
      fail ? Promise.resolve(new Response("boom", { status: 500 })) : api.fetcher(input, init),
    );
    await expect(drive.listMaps()).rejects.toThrow("500 boom");
    fail = false;
    expect(await drive.listMaps()).toEqual([]);
  });

  it("reads a picked file", async () => {
    const api = fakeApi();
    api.files.push({ id: "picked", name: "x.json", parent: "elsewhere", folder: false, body: "{}" });
    expect(await new GoogleDriveClient(async () => "tok", api.fetcher).readFile("picked")).toBe("{}");
  });

  it("follows result pages", async () => {
    const pages = [
      { files: [{ id: "root", name: "MindMapTool" }] },
      { files: [{ id: "a", name: "A" }], nextPageToken: "p2" },
      { files: [{ id: "b", name: "B" }] },
    ];
    const seen: string[] = [];
    const drive = new GoogleDriveClient(async () => "tok", async (input) => {
      seen.push(new URL(String(input)).searchParams.get("pageToken") ?? "");
      return new Response(JSON.stringify(pages.shift()));
    });
    expect((await drive.listMaps()).map((m) => m.id)).toEqual(["a", "b"]);
    expect(seen).toEqual(["", "", "p2"]);
  });
});
