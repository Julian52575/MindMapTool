import { expect, type Page } from "@playwright/test";

export async function createMap(page: Page, name: string) {
  await page.getByRole("toolbar").getByRole("button", { name: "New map" }).click();
  const dialog = page.getByRole("dialog", { name: "New map" });
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("application", { name: `Mind map ${name}` })).toBeVisible();
}

/** Adds a child to the selected node from the keyboard and names it. */
export async function addChild(page: Page, title: string) {
  await page.getByRole("application").press("Insert");
  await page.getByLabel("Node title").fill(title);
  await page.getByLabel("Node title").press("Enter");
}
