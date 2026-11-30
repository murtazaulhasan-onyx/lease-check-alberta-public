import { expect, test } from "@playwright/test";

const noHorizontalScroll = async (page: import("@playwright/test").Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

test("narrow mobile layout: no horizontal scroll, keyboard-reachable results", async ({ page }) => {
  for (const path of ["/", "/evaluation", "/sources", "/about"]) {
    await page.goto(path);
    await noHorizontalScroll(page);
  }
  await page.goto("/");
  await page.getByTestId("sample-L02").click();
  await page.getByTestId("analyze").click();
  await expect(page.getByTestId("results-heading")).toBeFocused();
  await noHorizontalScroll(page);
  const head = page.locator('[data-testid="finding"][data-rule="DEP-001"] .finding-head');
  await head.focus();
  await page.keyboard.press("Enter");
  await expect(head).toHaveAttribute("aria-expanded", "true");
  await noHorizontalScroll(page);
});
