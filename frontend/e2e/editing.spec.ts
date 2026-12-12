import { expect, test } from "@playwright/test";
import { createMap } from "./helpers";

test("the + bubble shows on hover, adds a node and puts the cursor in its title (D69)", async ({ page }) => {
  await page.goto("./");
  await createMap(page, "Bubbles");
  const canvas = page.getByRole("application");
  // Select a child so the main node shows its bubble only on hover.
  await canvas.press("Insert");
  await page.getByLabel("Title", { exact: true }).fill("Above");
  const root = canvas.locator("[data-key]", { has: page.locator("text", { hasText: "Bubbles" }) });
  const bubble = root.locator("[data-plus]");
  await expect(bubble).toHaveCount(1);
  await page.mouse.move(0, 0);
  await expect(bubble).toHaveCSS("opacity", "0");
  await root.locator("text").first().hover();
  await expect(bubble).toHaveCSS("opacity", "1");
  // "Above" took the top, so the bubble faces down, away from it.
  const [node, plus] = await Promise.all([root.locator("rect").last().boundingBox(), bubble.boundingBox()]);
  expect(plus!.y).toBeGreaterThan(node!.y + node!.height - 1);
  await bubble.click();
  const title = page.getByLabel("Node title");
  await expect(title).toBeFocused();
  await expect(title).toHaveValue("");
  await page.keyboard.type("Beside");
  await page.keyboard.press("Enter");
  await expect(canvas.locator("text", { hasText: "Beside" })).toBeVisible();
  // still a single bubble, now in the widest remaining gap
  await expect(root.locator("[data-plus]")).toHaveCount(1);
});

test("tags as chips, suggested across nodes, and the filter highlights them (D70, D71)", async ({ page }) => {
  await page.goto("./");
  await createMap(page, "Tagged");
  const canvas = page.getByRole("application");
  const tags = page.getByLabel("Tags");
  await tags.fill("bio");
  await tags.press("Enter");
  await canvas.press("Insert");
  await page.getByLabel("Title", { exact: true }).fill("Cell");
  await expect(page.locator("datalist option[value=bio]")).toHaveCount(1);
  await tags.fill("chem,");
  await expect(page.getByRole("list", { name: "Current tags" }).getByRole("listitem")).toHaveText(["chem×"]);

  await page.getByRole("button", { name: "Filter" }).click();
  await page.getByLabel("bio", { exact: true }).check();
  const node = (text: string) => canvas.locator("[data-key]", { has: page.locator("text", { hasText: text }) });
  await expect(node("Tagged")).toHaveClass(/match/);
  await expect(node("Cell")).toHaveClass(/faded/);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Remove tag chem" }).click();
  await page.getByRole("button", { name: "Filter" }).click();
  await expect(page.getByLabel("chem", { exact: true })).toHaveCount(0);
});

test("the node panel resizes by dragging its edge (D72)", async ({ page }) => {
  await page.goto("./");
  await createMap(page, "Wide");
  const handle = page.getByRole("separator", { name: "Resize the node panel" });
  const panel = page.locator(".panel");
  const before = (await panel.boundingBox())!.width;
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x - 100, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await panel.boundingBox())!.width - before)).toBeGreaterThan(80);
  await page.reload();
  await expect.poll(async () => Math.round((await page.locator(".panel").boundingBox())!.width - before)).toBeGreaterThan(80);
});

test("keyboard only: type a title, reach a + bubble with the arrows, add with Enter (D73)", async ({ page }) => {
  await page.goto("./");
  await createMap(page, "Keys");
  const canvas = page.getByRole("application");
  await canvas.focus();
  await page.keyboard.type("Hub");
  const title = page.getByLabel("Node title");
  await expect(title).toBeFocused();
  await expect(title).toHaveValue("Hub");
  await page.keyboard.press("Enter");
  await expect(canvas).toBeFocused();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Hub");
  // a lone main node's bubble faces up
  await page.keyboard.press("ArrowUp");
  await expect(page.getByText("Add a child to Hub: press Enter")).toBeAttached();
  await page.keyboard.press("Enter");
  await expect(title).toBeFocused();
  await page.keyboard.type("Spoke");
  await page.keyboard.press("Enter");
  await expect(canvas.locator("text", { hasText: "Spoke" })).toBeVisible();
  // Enter on a selected node adds a child; Space edits its title
  await page.keyboard.press("Enter");
  await page.keyboard.type("Leaf");
  await page.keyboard.press("Enter");
  await expect(canvas.locator("text", { hasText: "Leaf" })).toBeVisible();
  await page.keyboard.press("Space");
  await expect(title).toHaveValue("Leaf");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Icon: No icon" }).click();
  await page.getByRole("button", { name: "Launch" }).click();
  await expect(canvas.locator("text", { hasText: "🚀 Leaf" })).toBeVisible();
});

test("full screen keeps only the map, edge to edge (D74)", async ({ page }) => {
  await page.goto("./");
  await createMap(page, "Big");
  await page.getByRole("button", { name: "Full screen" }).click();
  await expect(page.getByRole("button", { name: "Full screen" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".panel")).toBeHidden();
  await expect(page.getByRole("navigation")).toBeHidden();
  // Firefox resizes the window to the screen in full screen, so measure the window itself.
  await expect
    .poll(async () => {
      const box = (await page.locator(".canvas").boundingBox())!;
      const win = await page.evaluate(() => [innerHeight, innerWidth]);
      return [Math.round(box.y), Math.round(box.y + box.height) - win[0], Math.round(box.width) - win[1]];
    })
    .toEqual([0, 0, 0]);
  await page.getByRole("button", { name: "Full screen" }).click();
  await expect(page.locator(".panel")).toBeVisible();
});
