import { expect, test } from "@playwright/test";
import { join } from "node:path";

/**
 * PDF intake in the browser (local mode; the pilot uses the same client with Access and consent):
 * selectable text, mixed text/image pages with explicit page states, OCR recovery that keeps the
 * original page numbers, and limits shown before submission. Fixture provider: no model calls.
 */
const pdf = (name: string) => join(__dirname, "..", "..", "public", "fixtures", "pdf", name);
const finding = (page: import("@playwright/test").Page, rule: string, clause: string) => page.locator(`[data-testid="finding"][data-rule="${rule}"][data-clause="${clause}"]`);

test("L13 selectable-text PDF: 8 pages kept in order; findings keep their page numbers", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "PDF" }).click();
  await expect(page.getByTestId("pdf-limits")).toContainText("10 MB and 30 pages");
  await page.getByTestId("pdf-input").setInputFiles(pdf("L13-text.pdf"));
  await expect(page.getByLabel("Page 8")).toHaveValue(/SIGNATURES/);
  await expect(page.getByLabel("Page 7")).toHaveValue(/SCHEDULE A/);
  await page.getByTestId("continue").click();
  await expect(page.getByTestId("page-select")).toContainText("8 pages in this document");
  await page.getByTestId("analyze").click();
  await expect(finding(page, "SUB-001", "12")).toHaveAttribute("data-label", "potential_conflict");
  await expect(finding(page, "DEP-004", "6")).toHaveAttribute("data-label", "potential_conflict");
  await expect(page.getByTestId("partial-disclosure")).toHaveCount(0);
});

test("mixed PDF: pages without text are listed; continuing with text pages discloses the rest", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "PDF" }).click();
  await page.getByTestId("pdf-input").setInputFiles(pdf("L13-mixed.pdf"));
  const states = page.getByTestId("pdf-page-states").locator("li");
  await expect(states).toHaveCount(8);
  await expect(states.nth(6)).toHaveAttribute("data-state", "no-text");
  await expect(states.nth(7)).toHaveAttribute("data-state", "no-text");
  await expect(states.nth(0)).toHaveText("Page 1: text found");
  await expect(page.getByTestId("pdf-pages")).toContainText("no text on pages 7–8");
  await page.getByTestId("pdf-text-only").click();
  await page.getByTestId("continue").click();
  await expect(page.getByTestId("empty-pages")).toContainText("Pages 7–8 have no text");
  await page.getByTestId("analyze").click();
  await expect(page.getByTestId("partial-disclosure")).toContainText("Reviewed pages 1–6 of 8. Pages 7–8 were not reviewed.");
});

test("mixed PDF: OCR recovery on this device, proofing and confirmation, original page numbers", async ({ page }) => {
  test.setTimeout(400_000);
  await page.goto("/");
  await page.getByRole("tab", { name: "PDF" }).click();
  await page.getByTestId("pdf-input").setInputFiles(pdf("L13-mixed.pdf"));
  await page.getByTestId("pdf-recover").click();
  const transcript = page.getByTestId("transcript");
  await expect(page.getByTestId("text-source-pdf")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("confirm-transcript")).toBeDisabled();
  for (let i = 1; i <= 8; i++) {
    if (i >= 7) await expect(transcript).toHaveValue(i === 7 ? /Quiet hours/ : /SIGNATURES/i, { timeout: 150_000 });
    if (i === 7) await transcript.fill((await transcript.inputValue()).replace(/Quiet hours[^\n]*/, "Quiet hours are from 10 p.m. to 7 a.m."));
    await page.getByTestId("page-reviewed").check();
    if (i < 8) await page.getByRole("button", { name: "Next page" }).click();
  }
  await page.getByTestId("confirm-transcript").check();
  await page.getByTestId("continue").click();
  await expect(page.getByTestId("text-analyzed")).toContainText("your confirmed transcript, all 8 pages");
  await page.getByTestId("analyze").click();
  await expect(finding(page, "SUB-002", "12")).toHaveAttribute("data-label", "potential_conflict");
  await expect(page.getByTestId("partial-disclosure")).toHaveCount(0);
});

test("paste: the page limit is shown and enforced before submission", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Paste text" }).click();
  await expect(page.locator("#paste-help")).toContainText("Up to 30 pages");
  await page.getByLabel("Paste the lease text").fill(Array.from({ length: 31 }, (_, i) => `${i + 1}. Clause on page ${i + 1}.`).join("\n--- page break ---\n"));
  await expect(page.getByText("31 / 30 pages")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
});
