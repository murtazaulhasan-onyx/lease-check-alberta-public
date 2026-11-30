import { expect, test, type Page, type Request } from "@playwright/test";
import { longLeasePages } from "../fixtures/long-lease";

/**
 * Cost approval against a server configured for the AI provider with the course demo's caps and NO
 * credentials: estimates and approval checks run for real, and the provider then fails without any
 * network call. No model call, no spend.
 */
function reviews(page: Page) {
  const calls: Request[] = [];
  page.on("request", (r) => r.url().endsWith("/api/review") && calls.push(r));
  return calls;
}

test("L02: estimate, then one approved request even on a double click", async ({ page }) => {
  await page.goto("/");
  const calls = reviews(page);
  await page.getByTestId("sample-L02").click();
  const est = page.getByTestId("estimate-paid");
  await expect(est).toContainText("claude-sonnet-5-5");
  await expect(est).toContainText("Expected cost");
  await expect(page.getByTestId("estimate-max")).toContainText("limit US$0.104 per review");
  await expect(est).toContainText("1 (no automatic retry)");
  await expect(page.getByTestId("estimate")).toContainText("Sent to Anthropic:");
  const approve = page.getByTestId("analyze");
  await expect(approve).toHaveText("Approve analysis");
  await approve.dblclick();
  await expect(page.getByTestId("state-failed")).toBeVisible(); // no key here: the provider fails, visibly
  expect(calls).toHaveLength(1);
  const body = calls[0].postDataJSON();
  expect(body.approval.digest).toMatch(/^[0-9a-f]{64}$/);
  expect(body.approval.maxBudgetUsd).toBeLessThanOrEqual(0.104);
  // "Try again" returns to the approval step rather than re-sending a paid request.
  await page.getByTestId("retry").click();
  await expect(page.getByRole("heading", { name: "Choose pages and approve" })).toBeVisible();
  expect(calls).toHaveLength(1);
});

test("a tampered approval is refused and the estimate is refreshed", async ({ page }) => {
  await page.goto("/");
  await page.route("**/api/review", async (route) => {
    const b = route.request().postDataJSON();
    b.approval.digest = "f".repeat(64);
    await route.continue({ postData: JSON.stringify(b) });
  });
  await page.getByTestId("sample-L02").click();
  await page.getByTestId("analyze").click();
  await expect(page.getByTestId("review-error")).toContainText("The estimate changed.");
  await expect(page.getByRole("heading", { name: "Choose pages and approve" })).toBeVisible();
  await expect(page.getByTestId("estimate-paid")).toBeVisible();
});

test("over the limit: nothing is sent; a fitting selection is offered", async ({ page }) => {
  await page.goto("/");
  const calls = reviews(page);
  await page.getByRole("tab", { name: "Paste text" }).click();
  await page.getByLabel("Paste the lease text").fill(longLeasePages().join("\n--- page break ---\n"));
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByTestId("continue").click();
  await expect(page.getByTestId("over-limit")).toContainText("Over the per-review limit");
  await expect(page.getByTestId("over-limit")).toContainText("never cut off silently");
  await expect(page.getByTestId("analyze")).toBeDisabled();
  // Choosing the first 10 pages is re-estimated on the server: still over the demo limit, with a smaller range offered.
  const est = page.waitForRequest((r) => r.url().endsWith("/api/estimate") && JSON.parse(r.postData() ?? "{}").pages?.length === 10);
  await page.getByTestId("sel-first10").check();
  await est;
  await expect(page.getByTestId("estimate-paid")).toContainText("1–10 of 30");
  await expect(page.getByTestId("over-limit")).toBeVisible();
  await expect(page.getByTestId("suggestion").first()).toContainText(/page 1 only/i);
  await page.getByTestId("suggestion").first().click();
  await expect(page.getByTestId("over-limit")).toHaveCount(0);
  await expect(page.getByTestId("analyze")).toBeEnabled();
  await expect(page.getByTestId("text-analyzed")).toContainText(/pages? [\d–, ]+ of 30/);
  // Changing pages or going back makes no review call.
  await page.getByTestId("change-pages").click();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  expect(calls).toHaveLength(0);
});
