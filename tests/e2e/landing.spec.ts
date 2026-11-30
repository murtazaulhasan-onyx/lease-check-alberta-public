import { expect, test } from "@playwright/test";

test("landing preview: select a highlighted clause to reveal the finding and the official law", async ({ page }) => {
  await page.goto("/");
  const detail = page.getByTestId("preview-detail");
  await expect(detail).toContainText("may conflict");
  const mark = page.getByTestId("preview-mark-4-ENT-001");
  await mark.click();
  await expect(mark).toHaveAttribute("aria-pressed", "true");
  await expect(detail).toContainText("Potential conflict");
  await expect(detail).toContainText("12 hours");
  await expect(detail).toContainText("s. 23(4)(a)");
  await expect(detail).toContainText("at least 24 hours");
  await expect(detail.getByRole("link", { name: "Official text" })).toHaveAttribute("href", /kings-printer\.alberta\.ca/);
  await mark.click();
  await expect(mark).toHaveAttribute("aria-pressed", "false");
});

test("landing preview works from the keyboard, and the hero actions open the workspace", async ({ page }) => {
  await page.goto("/");
  const mark = page.getByTestId("preview-mark-3-DEP-001");
  await mark.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("preview-detail")).toContainText("No issue found in this check");
  await expect(page.getByTestId("preview-detail")).toContainText("s. 43(1)");
  await page.getByTestId("cta-review").click();
  await expect(page.locator("#tab-paste")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#tab-paste")).toBeFocused();
  await page.getByTestId("cta-sample").click();
  await expect(page.locator("#tab-sample")).toHaveAttribute("aria-selected", "true");
});

test("reduced motion: the lease preview is static (no 3D tilt)", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  await page.goto("/");
  expect(await page.locator(".paper-stack").evaluate((el) => getComputedStyle(el).transform)).toBe("none");
  await ctx.close();
});
