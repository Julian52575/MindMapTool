import type { Layout } from "./layout";
import type { ResolvedTheme } from "./palette";
import { shapes } from "./shapes";

export const EXPORT_MARGIN = 24;
const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

export function exportSize(layout: Layout): { width: number; height: number } {
  const b = layout.bounds;
  return { width: Math.ceil(b.maxX - b.minX + EXPORT_MARGIN * 2), height: Math.ceil(b.maxY - b.minY + EXPORT_MARGIN * 2) };
}

/** A standalone SVG of the whole layout, sized to fit it, with no background (D32). */
export function layoutToSvg(layout: Layout, theme: ResolvedTheme, title: string): string {
  const { width, height } = exportSize(layout);
  const ox = EXPORT_MARGIN - layout.bounds.minX;
  const oy = EXPORT_MARGIN - layout.bounds.minY;
  const { nodes, links } = shapes(layout, theme);
  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">`,
    `<title>${esc(title)}</title>`,
    `<g transform="translate(${ox} ${oy})" font-family="${esc(FONT)}">`,
  ];
  for (const l of links) out.push(`<path d="${l.d}" fill="none" stroke="${l.stroke}" stroke-width="2"/>`);
  for (const s of nodes) {
    const dash = s.dashed ? ' stroke-dasharray="5 3"' : "";
    out.push(
      `<g><title>${esc(s.node.title)}</title>`,
      `<rect x="${s.x}" y="${s.y}" width="${s.width}" height="${s.height}" rx="${s.rx}" fill="${s.fill}" stroke="${s.stroke}" stroke-width="${s.strokeWidth}"${dash}/>`,
      `<text x="${s.node.x}" y="${s.node.y}" fill="${s.textColour}" font-size="${s.fontSize}"${s.bold ? ' font-weight="700"' : ""} text-anchor="middle" dominant-baseline="central">${esc(s.text)}${s.badge ? ` ${esc(s.badge)}` : ""}</text>`,
      s.count ? `<text x="${s.x + s.width}" y="${s.y}" font-size="13" text-anchor="middle" dominant-baseline="central">${s.count}</text>` : "",
      `</g>`,
    );
  }
  out.push("</g></svg>");
  return out.join("\n");
}
