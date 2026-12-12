import { downloadBlob, exportFileName, imageFileName, IMAGE_TYPE, svgToPng, toWebp } from "./image";

function fakeCanvas(result: Blob | null, ctx: unknown = { drawImage: vi.fn() }) {
  const canvas = { width: 0, height: 0, getContext: () => ctx, toBlob: (cb: (b: Blob | null) => void) => cb(result) };
  return { createElement: () => canvas, canvas } as unknown as Document & { canvas: typeof canvas };
}

describe("toWebp", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps WebP as is", async () => {
    const webp = new Blob(["x"], { type: IMAGE_TYPE });
    expect(await toWebp(webp)).toBe(webp);
  });

  it("re-encodes other images through a canvas", async () => {
    vi.stubGlobal("createImageBitmap", async () => ({ width: 3, height: 2, close: vi.fn() }));
    const out = new Blob(["w"], { type: IMAGE_TYPE });
    const doc = fakeCanvas(out);
    expect(await toWebp(new Blob(["p"], { type: "image/png" }), doc)).toBe(out);
    expect(doc.canvas).toMatchObject({ width: 3, height: 2 });
  });

  it("fails clearly without a canvas or an encoder", async () => {
    vi.stubGlobal("createImageBitmap", async () => ({ width: 1, height: 1, close: vi.fn() }));
    await expect(toWebp(new Blob(["p"], { type: "image/png" }), fakeCanvas(null, null))).rejects.toThrow("no 2D canvas");
    await expect(toWebp(new Blob(["p"], { type: "image/png" }), fakeCanvas(null))).rejects.toThrow(/cannot encode/);
  });
});

describe("svgToPng", () => {
  afterEach(() => vi.restoreAllMocks());

  it("draws the SVG at its size and frees the object URL", async () => {
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:x");
    // jsdom has no HTMLImageElement.decode
    Object.defineProperty(HTMLImageElement.prototype, "decode", { configurable: true, value: async () => {} });
    const png = new Blob(["png"], { type: "image/png" });
    const doc = fakeCanvas(png);
    expect(await svgToPng("<svg/>", 40, 30, doc)).toBe(png);
    expect(doc.canvas).toMatchObject({ width: 40, height: 30 });
    expect(revoke).toHaveBeenCalledWith("blob:x");
    await expect(svgToPng("<svg/>", 1, 1, fakeCanvas(null, null))).rejects.toThrow("no 2D canvas");
    Reflect.deleteProperty(HTMLImageElement.prototype, "decode");
  });
});

describe("files", () => {
  it("names exports <map_name>-<save_count>.<format>", () => {
    expect(exportFileName("Photosynthesis", 3, "png")).toBe("Photosynthesis-3.png");
    expect(exportFileName("a/b: c", 0, "svg")).toBe("a-b- c-0.svg");
    expect(exportFileName("  ", 1, "svg")).toBe("map-1.svg");
  });

  it("makes image names with the right extension", () => {
    expect(imageFileName("image/webp")).toMatch(/^[a-z0-9]+\.webp$/);
    expect(imageFileName("image/png")).toMatch(/\.png$/);
  });

  it("downloads through a temporary link", () => {
    vi.useFakeTimers();
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:y");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    downloadBlob(new Blob(["x"]), "a.txt");
    expect(click).toHaveBeenCalled();
    expect(document.querySelector("a[download]")).toBeNull();
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledWith("blob:y");
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
});
