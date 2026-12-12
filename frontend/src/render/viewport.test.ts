import { ensureVisible, fit, MAX_SCALE, pan, zoomAt } from "./viewport";

describe("viewport", () => {
  it("zooms around a fixed screen point and clamps the scale", () => {
    const v = zoomAt({ x: 0, y: 0, scale: 1 }, 2, 100, 50);
    expect(v).toEqual({ scale: 2, x: -100, y: -50 });
    // world point under (100, 50) is unchanged
    expect((100 - v.x) / v.scale).toBe(100);
    expect(zoomAt(v, 100, 0, 0).scale).toBe(MAX_SCALE);
  });

  it("pans", () => {
    expect(pan({ x: 1, y: 2, scale: 1 }, 3, 4)).toEqual({ x: 4, y: 6, scale: 1 });
  });

  it("fits and centres bounds, never zooming in past 1", () => {
    const v = fit({ minX: -100, minY: -50, maxX: 100, maxY: 50 }, 1000, 500);
    expect(v).toEqual({ scale: 1, x: 500, y: 250 });
    const small = fit({ minX: 0, minY: 0, maxX: 2000, maxY: 100 }, 1080, 500);
    expect(small.scale).toBeCloseTo(0.5);
  });

  it("pans a point back on screen only when needed", () => {
    const v = { x: 0, y: 0, scale: 1 };
    expect(ensureVisible(v, 500, 300, 1000, 600)).toBe(v);
    expect(ensureVisible(v, 10, 590, 1000, 600)).toEqual({ x: 70, y: -70, scale: 1 });
    expect(ensureVisible(v, 990, 10, 1000, 600)).toEqual({ x: -70, y: 70, scale: 1 });
  });
});
