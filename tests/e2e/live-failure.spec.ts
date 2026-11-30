import { expect, test } from "@playwright/test";

/**
 * Server configured for the AI provider with NO credentials (no network call, no spend).
 * A live failure must be shown as a failure; the fixture backup only runs when the user chooses it,
 * and its result is labelled as that choice.
 */
test("live-mode failure is visible and distinct from choosing the fixture backup", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("live-banner")).toContainText("AI-assisted");
  await page.getByTestId("sample-L02").click();
  await page.getByTestId("analyze").click();
  await expect(page.getByTestId("state-failed")).toContainText("The AI analysis failed");
  await expect(page.getByTestId("finding")).toHaveCount(0);
  await expect(page.getByTestId("fixture-result-label")).toHaveCount(0);
  await expect(page.getByTestId("live-result-label")).toContainText("did not complete");
  await expect(page.getByTestId("live-result-label")).not.toContainText("extracted facts");

  await page.getByTestId("fixture-backup").click();
  await expect(page.getByTestId("fixture-result-label")).toContainText("Offline fixture backup");
  await expect(page.getByTestId("fixture-result-label")).toContainText("you chose this");
  await expect(page.locator('[data-testid="finding"][data-rule="DEP-001"]')).toHaveAttribute("data-label", "potential_conflict");
  await page.getByTestId("run-details").locator("summary").click();
  await expect(page.getByTestId("run-details")).toContainText("Fixture backup (user's choice)");
});
