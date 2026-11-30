import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LEASE_BY_ID } from "../../src/fixtures/leases";

const fixtures = join(__dirname, "..", "..", "public", "fixtures");
const finding = (page: Page, clause: string, rule: string) => page.locator(`[data-testid="finding"][data-clause="${clause}"][data-rule="${rule}"]`);

test("sample flow: grounded flag, evidence + source panels, letter copy and download", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("fixture-banner")).toBeVisible();
  await page.getByTestId("sample-L02").click();
  await page.getByTestId("analyze").click();
  await expect(page.getByTestId("results-heading")).toHaveText("Deposit over the limit");
  await expect(page.getByTestId("count-potential_conflict")).toContainText("2");

  const dep = finding(page, "3", "DEP-001");
  await expect(dep).toHaveAttribute("data-label", "potential_conflict");
  await dep.locator(".finding-head").click();
  await expect(dep.getByLabel("From your lease")).toContainText("security deposit of $2,100");
  await expect(dep.getByLabel("From Alberta law")).toContainText("RTA s. 43");
  await expect(dep.getByLabel("From Alberta law").getByRole("link", { name: /Residential Tenancies Act/ })).toHaveAttribute("href", /kings-printer\.alberta\.ca/);
  await expect(page.locator(".lease-viewer mark[data-primary='true']")).toContainText("$2,100");

  await dep.getByTestId("add-to-letter").check();
  const letter = page.getByTestId("letter-text");
  await expect(letter).toHaveValue(/\[Your name\]/);
  await expect(letter).toHaveValue(/security deposit of \$2,100/);
  await letter.fill((await letter.inputValue()) + "\nEdited by renter.");
  await page.getByTestId("letter-copy").click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Edited by renter.");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId("letter-download").click()]);
  expect(dl.suggestedFilename()).toBe("letter-to-landlord.txt");

  // The letter is reachable from a sticky bar once a validated finding is selected.
  await expect(page.getByTestId("go-letter")).toBeVisible();

  await page.getByTestId("reset").click();
  await expect(page.getByRole("heading", { name: "Start a review" })).toBeVisible();
  await expect(page.getByTestId("results-heading")).toHaveCount(0);
});

test("clean lease: zero flags with scoped wording and coverage", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("sample-L01").click();
  await page.getByTestId("analyze").click();
  await expect(page.getByTestId("zero-flags")).toContainText("No potential conflicts surfaced in the checks completed.");
  await expect(page.getByTestId("zero-flags")).toContainText("This is not a determination that the lease is legal or safe to sign.");
  await expect(page.getByTestId("coverage")).toContainText("Checks that ran");
  await expect(page.getByTestId("coverage")).toContainText("Not addressed in this lease");
  // "No issue" results are collapsed by default and always show the exact condition checked.
  const noIssue = page.getByTestId("section-no_issue_found");
  await noIssue.locator("summary").click();
  const first = noIssue.locator('[data-testid="finding"]').first();
  await first.locator(".finding-head").click();
  await expect(first.getByLabel("What was checked")).toContainText("Only the listed rules were checked.");
  // Every clause stays visible in the clause-by-clause coverage, including ones with no result.
  await page.getByTestId("clause-coverage").locator("summary").click();
  await expect(page.getByTestId("clause-coverage")).toContainText("No supported result");
  await expect(page.getByTestId("letter")).toHaveCount(0);
});

test("uncertainty and out-of-scope states", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("sample-L09").click();
  await page.getByTestId("analyze").click();
  await expect(page.getByTestId("scope-uncertain")).toBeVisible();
  await expect(page.getByTestId("count-potential_conflict")).toContainText("0");
  await page.getByTestId("reset").click();
  await page.getByTestId("sample-L10").click();
  await page.getByTestId("analyze").click();
  await expect(page.getByTestId("state-out-of-scope")).toContainText("outside what Lease Check covers");
});

test("paste flow", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Paste text" }).click();
  await page.getByLabel("Paste the lease text").fill(LEASE_BY_ID.L03.pages.join("\n--- page break ---\n"));
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByTestId("continue").click();
  await expect(page.getByTestId("text-analyzed")).toContainText(/the text you pasted, as you checked it, all \d+ pages?/);
  await page.getByTestId("analyze").click();
  await expect(page.getByTestId("count-potential_conflict")).toContainText("3");
  await expect(finding(page, "4", "ENT-001")).toHaveAttribute("data-label", "potential_conflict");
});

test("PDF flow: selectable text keeps page boundaries", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "PDF" }).click();
  await page.getByTestId("pdf-input").setInputFiles(join(fixtures, "pdf", "L01-text.pdf"));
  await expect(page.getByLabel("Page 2")).toBeVisible();
  await expect(page.getByLabel("Page 2")).toHaveValue(/Rent Increases/);
  await page.getByTestId("continue").click();
  await page.getByTestId("analyze").click();
  await expect(page.getByTestId("zero-flags")).toBeVisible();
  await expect(finding(page, "5", "RNT-001")).toHaveAttribute("data-label", "no_issue_found");
});

test("PDF flow: image-only PDF explains how to proceed", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "PDF" }).click();
  await page.getByTestId("pdf-input").setInputFiles(join(fixtures, "pdf", "L05-scan.pdf"));
  await expect(page.getByTestId("pdf-pages")).toContainText("No selectable text found.");
  await expect(page.getByTestId("pdf-page-states").locator("li[data-state='no-text']")).toHaveCount(2);
  await expect(page.getByTestId("pdf-text-only")).toHaveCount(0);
  await page.getByRole("button", { name: "Use photos instead" }).click();
  await expect(page.getByRole("tab", { name: "Photos" })).toHaveAttribute("aria-selected", "true");
});

test("photo flow: OCR correction, confirmation gate and invalidation", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/");
  await page.getByTestId("sample-photos-L05").click();
  const transcript = page.getByTestId("transcript");
  await expect(transcript).toHaveValue(/Security Deposit/, { timeout: 120_000 });
  await expect(page.getByTestId("continue")).toBeDisabled();
  await expect(page.getByTestId("confirm-transcript")).toBeDisabled();

  // The photo's glare makes OCR read $1,300; the renter corrects it against the image.
  const ocrText = await transcript.inputValue();
  expect(ocrText).toContain("$1,300");
  // OCR is confident about the misread, so it must still be surfaced for checking.
  await expect(page.getByTestId("numbers-to-verify")).toContainText("$1,300");
  await transcript.fill(ocrText.replace("$1,300", "$1,800"));
  await page.getByTestId("page-reviewed").check();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(transcript).toHaveValue(/Early Termination/, { timeout: 120_000 });
  await page.getByTestId("page-reviewed").check();
  await page.getByTestId("confirm-transcript").check();
  await expect(page.getByTestId("continue")).toBeEnabled();

  // Any later change invalidates confirmation.
  await transcript.fill((await transcript.inputValue()) + " ");
  await expect(page.getByTestId("confirm-transcript")).not.toBeChecked();
  await expect(page.getByTestId("continue")).toBeDisabled();
  await page.getByTestId("page-reviewed").check();
  await page.getByTestId("confirm-transcript").check();
  // Reordering also invalidates.
  await page.getByRole("button", { name: "Move page 2 earlier" }).click();
  await expect(page.getByTestId("confirm-transcript")).not.toBeChecked();
  await page.getByRole("button", { name: "Move page 1 later" }).click();
  await page.getByTestId("confirm-transcript").check();

  await page.getByTestId("continue").click();
  await expect(page.getByText("Photos are never sent")).toBeVisible();
  await page.getByTestId("analyze").click();
  await expect(finding(page, "3", "DEP-001")).toHaveAttribute("data-label", "potential_conflict");
  await expect(finding(page, "3", "DEP-003")).toHaveAttribute("data-label", "potential_conflict");
});

test("server rejects a photo transcript that skipped confirmation", async ({ request }) => {
  const res = await request.post("/api/review", { data: { kind: "text", source: "photo", consent: true, pages: [{ id: "a", rotation: 0, text: readFileSync(join(__dirname, "..", "..", "src", "fixtures", "leases.ts"), "utf8").slice(0, 500) }] } });
  expect(res.status()).toBe(409);
});

test("location mismatch: a lease for another province must be acknowledged before analysis", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Paste text" }).click();
  await page.getByLabel("Paste the lease text").fill("RESIDENTIAL TENANCY AGREEMENT. Premises: 12 Example Street, Toronto, Ontario.\n1. Rent. Rent is $1,500 per month.\n2. Deposit. The security deposit is $1,500.");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByTestId("continue").click();
  await expect(page.getByTestId("location-check")).toContainText("Alberta");
  await expect(page.getByTestId("location-check")).toContainText("another province");
  await expect(page.getByTestId("analyze")).toBeDisabled();
  await page.getByTestId("location-ack").check();
  await page.getByTestId("analyze").click();
  await expect(page.getByTestId("state-out-of-scope")).toBeVisible();
});
