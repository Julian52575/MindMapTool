import { expect, test } from "@playwright/test";

test("the app loads under the Pages path", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByText("Mind Map Tool", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Mind mapping" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByText(/^Build \S+/)).toBeVisible();
});
