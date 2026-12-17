import { ensureVisible, fit, focusBounds, frame, MAX_SCALE, visibleFraction, pan, zoomAt } from "./viewport";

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

  it("frames a node and its parent, zooming in up to the given cap", () => {
    const b = focusBounds([
      { x: 0, y: 0, width: 20, height: 10 },
      { x: 100, y: 50, width: 40, height: 20 },
    ]);
    expect(b).toEqual({ minX: -10, minY: -5, maxX: 120, maxY: 60 });
    expect(fit(b, 1000, 1000, 40, 1.5).scale).toBe(1.5);
    expect(fit(b, 1000, 1000).scale).toBe(1);
  });

  it("frames focus nodes without zooming in", () => {
    const a = { x: 0, y: 0, width: 100, height: 40 };
    const b = { x: 300, y: 0, width: 100, height: 40 };
    const v = { x: 500, y: 500, scale: 0.5 };
    expect(frame(v, [a, b], 1000, 1000)).toBe(v);
    // 3/4 on screen still counts as visible
    expect(visibleFraction({ x: 25, y: 20, scale: 1 }, a, 1000, 1000)).toBe(0.75);
    const off = { x: -2000, y: 0, scale: 0.5 };
    const moved = frame(off, [a, b], 1000, 1000);
    expect(moved.scale).toBe(0.5);
    expect(visibleFraction(moved, a, 1000, 1000)).toBe(1);
    expect(frame(off, [a, { ...b, x: 5000 }], 1000, 1000).scale).toBeLessThan(0.5);
  });
});
