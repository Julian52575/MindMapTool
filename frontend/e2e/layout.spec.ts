import { expect, test } from "@playwright/test";
import { addChild, createMap } from "./helpers";

test("a narrow half-screen window shows the map above a resizable node panel", async ({ page }) => {
  await page.setViewportSize({ width: 620, height: 650 });
  await page.goto("./");
  await createMap(page, "Split");
  await addChild(page, "A first idea");

  // Nothing may stretch the document below the app.
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(650);

  const canvas = page.getByRole("application");
  const height = async () => (await canvas.boundingBox())!.height;
  const before = await height();
  expect(before).toBeGreaterThanOrEqual(180);
  const filter = (await page.getByRole("button", { name: "Filter" }).boundingBox())!;
  const zoom = (await page.getByRole("button", { name: "Fit" }).boundingBox())!;
  expect(zoom.y).toBeGreaterThan(filter.y + filter.height);

  const handle = page.getByRole("separator", { name: "Resize the node panel height" });
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + 100, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 100, box.y + 60);
  await page.mouse.up();
  expect(await height()).toBeGreaterThan(before + 40);

  // Enter on the focused grip: visible, half, hidden, visible.
  await handle.press("Home");
  await handle.press("End");
  const panel = page.locator(".panel");
  await handle.press("Enter");
  await handle.press("Enter");
  await handle.press("Enter");
  await expect(panel).toBeVisible();
  await handle.press("Enter");
  await handle.press("Enter");
  await expect(panel).toBeHidden();
});
