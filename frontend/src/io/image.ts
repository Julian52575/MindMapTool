export const IMAGE_TYPE = "image/webp";
const QUALITY = 0.82;

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(`the browser cannot encode ${type}`))), type, quality),
  );
}

/**
 * Converts a pasted or imported image to WebP (D11, D13). Browsers that cannot
 * encode WebP return PNG from toBlob; that is accepted, not worked around (D38).
 */
export async function toWebp(blob: Blob, doc: Document = document): Promise<Blob> {
  if (blob.type === IMAGE_TYPE) return blob;
  const bitmap = await createImageBitmap(blob);
  const canvas = doc.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2D canvas");
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvasToBlob(canvas, IMAGE_TYPE, QUALITY);
}

export function imageFileName(type: string): string {
  const ext = type === "image/png" ? "png" : "webp";
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}.${ext}`;
}

/** Rasterises an SVG string at its own size, keeping the transparent background (D32). */
export async function svgToPng(svg: string, width: number, height: number, doc: Document = document): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    const canvas = doc.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no 2D canvas");
    ctx.drawImage(img, 0, 0, width, height);
    return await canvasToBlob(canvas, "image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function downloadBlob(blob: Blob, name: string, doc: Document = document): void {
  const url = URL.createObjectURL(blob);
  const a = doc.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  doc.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function safeFileName(name: string): string {
  const visible = [...name].map((c) => ((c.codePointAt(0) as number) < 0x20 ? "-" : c)).join("");
  return visible.replace(/[/\\:*?"<>|]+/g, "-").trim() || "map";
}

/** `<map_name>-<save_count>.<format>` (D32). */
export function exportFileName(name: string, version: number, ext: string): string {
  return `${safeFileName(name)}-${version}.${ext}`;
}
