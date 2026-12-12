import { expect, test } from "@playwright/test";
import { addChild, createMap } from "./helpers";

test("build a map, walk it in the parser, and find it again after a reload", async ({ page }) => {
  await page.goto("./");
  await createMap(page, "Photosynthesis");
  await addChild(page, "Light reactions");
  await page.getByRole("button", { name: "Add sibling" }).click();
  await page.getByLabel("Title", { exact: true }).fill("Calvin cycle");
  await page.getByLabel("Note (Markdown)").fill("Fixes **CO2**.");
  const canvas = page.getByRole("application");
  await expect(canvas.locator("text", { hasText: "Calvin cycle" })).toBeVisible();

  await page.getByRole("link", { name: "Parser" }).click();
  await expect(page.getByText("1 of 3")).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Calvin cycle" })).toBeVisible();
  await expect(page.locator("strong", { hasText: "CO2" })).toBeVisible();

  await page.reload();
  await page.getByRole("link", { name: "Mind mapping" }).click();
  await expect(page.getByRole("application").locator("text", { hasText: "Calvin cycle" })).toBeVisible();
});

test("arrow keys move along links (D28)", async ({ page }) => {
  await page.goto("./");
  await createMap(page, "Nav");
  // A first child sits straight above the root.
  await addChild(page, "Up");
  const canvas = page.getByRole("application");
  const title = page.getByLabel("Title", { exact: true });
  await canvas.press("ArrowDown");
  await expect(page.getByText("Link from Up to Nav")).toBeAttached();
  await canvas.press("ArrowDown");
  await expect(title).toHaveValue("Nav");
  await canvas.press("ArrowUp");
  await canvas.press("ArrowUp");
  await expect(title).toHaveValue("Up");
  await canvas.press("Control+z");
  await canvas.press("Control+z");
  await expect(canvas.locator("text", { hasText: "Up" })).toHaveCount(0);
});

test("settings: theme and clearing the cache", async ({ page }) => {
  await page.goto("./");
  await createMap(page, "Temp");
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByLabel("Dark").check();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Clear local cache…" }).click();
  const dialog = page.getByRole("dialog", { name: "Clear local cache?" });
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await dialog.getByRole("button", { name: "Clear cache" }).click();
  await page.getByRole("link", { name: "Mind mapping" }).click();
  await expect(page.getByText(/No map is open/)).toBeVisible();
});

test("the toolbar folds down to its bottom line by dragging it", async ({ page }) => {
  await page.goto("./");
  const handle = page.getByRole("separator", { name: "Resize the toolbar" });
  const full = Number(await handle.getAttribute("aria-valuenow"));
  expect(full).toBeGreaterThan(20);
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y - 500, { steps: 5 });
  await page.mouse.up();
  await expect(handle).toHaveAttribute("aria-valuenow", "0");
  // clipped by the folded panel, and inert
  await expect(page.getByRole("button", { name: "Open…", includeHidden: true })).not.toBeInViewport();
  // dragging further down than the content stops at full height
  const folded = (await handle.boundingBox())!;
  await page.mouse.move(folded.x + 50, folded.y + 3);
  await page.mouse.down();
  await page.mouse.move(folded.x + 50, folded.y + 800, { steps: 5 });
  await page.mouse.up();
  await expect(handle).toHaveAttribute("aria-valuenow", String(full));
  await page.reload();
  await expect(page.getByRole("button", { name: "Open…" })).toBeVisible();
});
