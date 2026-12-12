import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { addChild, createMap } from "./helpers";

test("PNG export fits the whole map on a transparent background (D32)", async ({ page }) => {
  await page.goto("./");
  await createMap(page, "Export me");
  await addChild(page, "Child");
  await page.getByRole("button", { name: "Save now" }).click();

  await page.getByRole("button", { name: "Export", exact: true }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "PNG image (default)" }).click()]);
  expect(download.suggestedFilename()).toBe("Export me-1.png");
  const bytes = await readFile((await download.path()) as string);
  expect(bytes.subarray(1, 4).toString()).toBe("PNG");

  const pixels = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext("2d") as CanvasRenderingContext2D;
    ctx.drawImage(img, 0, 0);
    const at = (x: number, y: number) => ctx.getImageData(x, y, 1, 1).data[3];
    return { width: img.width, height: img.height, corner: at(0, 0), centre: at(Math.floor(img.width / 2), Math.floor(img.height / 2)) };
  }, bytes.toString("base64"));
  expect(pixels.corner).toBe(0);
  expect(pixels.centre).toBeGreaterThan(0);
  expect(pixels.width).toBeGreaterThan(100);
  expect(pixels.height).toBeGreaterThan(100);

  await page.getByRole("button", { name: "Export", exact: true }).click();
  const [svg] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "SVG image" }).click()]);
  expect(svg.suggestedFilename()).toBe("Export me-1.svg");
  expect(await readFile((await svg.path()) as string, "utf8")).toContain("Child");
});
