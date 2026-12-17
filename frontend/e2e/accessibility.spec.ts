import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { addChild, createMap } from "./helpers";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

for (const theme of ["light", "dark"] as const) {
  test.describe(`${theme} theme`, () => {
    test.use({ colorScheme: theme });

    test("every page and dialog meets WCAG 2.2 AA, colour contrast included", async ({ page }) => {
      await page.goto("./");
      await expectAccessible(page);
      await createMap(page, "Accessible");
      await addChild(page, "Child");
      await page.getByLabel("Note (Markdown)").fill("Some *note*");
      await page.getByLabel("Tags").fill("topic");
      await page.getByLabel("Tags").press("Enter");
      await expectAccessible(page);
      await page.getByRole("button", { name: "Filter" }).click();
      await page.getByLabel("topic", { exact: true }).check();
      await expectAccessible(page);
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Icon: No icon" }).click();
      await expectAccessible(page);
      await page.keyboard.press("Escape");
      // The pressed Focus toggle has its own colours.
      await page.getByRole("button", { name: "Focus", exact: true }).click();
      await expect(page.getByRole("button", { name: "Focus", exact: true })).toHaveAttribute("aria-pressed", "true");
      await expectAccessible(page);

      await page.getByRole("button", { name: /Ask Claude/ }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectAccessible(page);
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: "Import AI result…" }).click();
      await expectAccessible(page);
      await page.keyboard.press("Escape");

      await page.getByRole("link", { name: "Parser" }).click();
      await expectAccessible(page);
      await page.getByRole("link", { name: "Settings" }).click();
      await expectAccessible(page);
    });
  });
}
