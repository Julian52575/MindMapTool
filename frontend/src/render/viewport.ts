import type { Bounds } from "./layout";

/** Screen = world × scale + (x, y). */
export interface Viewport {
  x: number;
  y: number;
  scale: number;
}

export const MIN_SCALE = 0.1;
export const MAX_SCALE = 4;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Zooms by `factor` keeping the screen point (px, py) still. */
export function zoomAt(v: Viewport, factor: number, px: number, py: number): Viewport {
  const scale = clamp(v.scale * factor, MIN_SCALE, MAX_SCALE);
  const k = scale / v.scale;
  return { scale, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
}

export function pan(v: Viewport, dx: number, dy: number): Viewport {
  return { ...v, x: v.x + dx, y: v.y + dy };
}

/** Fits `b` inside a `width` × `height` screen with a margin, never zooming past `maxScale`. */
export function fit(b: Bounds, width: number, height: number, margin = 40, maxScale = 1): Viewport {
  const w = Math.max(1, b.maxX - b.minX);
  const h = Math.max(1, b.maxY - b.minY);
  const scale = clamp(Math.min((width - margin * 2) / w, (height - margin * 2) / h, maxScale), MIN_SCALE, MAX_SCALE);
  return { scale, x: width / 2 - ((b.minX + b.maxX) / 2) * scale, y: height / 2 - ((b.minY + b.maxY) / 2) * scale };
}

/** Pans just enough to bring the world point (wx, wy) back on screen. */
export function ensureVisible(v: Viewport, wx: number, wy: number, width: number, height: number, margin = 80): Viewport {
  const sx = wx * v.scale + v.x;
  const sy = wy * v.scale + v.y;
  const dx = sx < margin ? margin - sx : sx > width - margin ? width - margin - sx : 0;
  const dy = sy < margin ? margin - sy : sy > height - margin ? height - margin - sy : 0;
  return dx || dy ? pan(v, dx, dy) : v;
}

/** The box around the nodes focus mode keeps on screen. */
export function focusBounds(nodes: readonly { x: number; y: number; width: number; height: number }[]): Bounds {
  return {
    minX: Math.min(...nodes.map((n) => n.x - n.width / 2)),
    minY: Math.min(...nodes.map((n) => n.y - n.height / 2)),
    maxX: Math.max(...nodes.map((n) => n.x + n.width / 2)),
    maxY: Math.max(...nodes.map((n) => n.y + n.height / 2)),
  };
}

type Box = { x: number; y: number; width: number; height: number };

/** The share of a node's area that is on screen. */
export function visibleFraction(v: Viewport, n: Box, width: number, height: number): number {
  const left = (n.x - n.width / 2) * v.scale + v.x;
  const top = (n.y - n.height / 2) * v.scale + v.y;
  const w = n.width * v.scale;
  const h = n.height * v.scale;
  const ow = Math.max(0, Math.min(left + w, width) - Math.max(left, 0));
  const oh = Math.max(0, Math.min(top + h, height) - Math.max(top, 0));
  return w * h > 0 ? (ow * oh) / (w * h) : 0;
}

/**
 * Focus mode: leaves the view alone while every node is at least 3/4 on screen,
 * otherwise centres them, zooming out only if they do not fit at the current scale.
 */
export function frame(v: Viewport, nodes: readonly Box[], width: number, height: number, margin = 80): Viewport {
  if (!nodes.length || nodes.every((n) => visibleFraction(v, n, width, height) >= 0.75)) return v;
  return fit(focusBounds(nodes), width, height, margin, v.scale);
}
