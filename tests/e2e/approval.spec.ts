import { expect, test, type Page, type Request } from "@playwright/test";
import { LEASE_BY_ID } from "../../src/fixtures/leases";
import { longLeasePages } from "../fixtures/long-lease";

/**
 * Sample preview, page selection, the estimate shown before analysis, partial-review disclosure
 * and missing context. Local server in fixture mode: no model, no spend.
 */
const finding = (page: Page, rule: string, clause?: string) => page.locator(`[data-testid="finding"][data-rule="${rule}"]${clause ? `[data-clause="${clause}"]` : ""}`);
function track(page: Page) {
  const calls: { url: string; body: string }[] = [];
  page.on("request", (r: Request) => {
    if (r.url().includes("/api/")) calls.push({ url: new URL(r.url()).pathname, body: r.postData() ?? "" });
  });
  return calls;
}

test("sample preview: every page, a page navigator, no request until a sample is used", async ({ page }) => {
  await page.goto("/");
  const calls = track(page);
  // A multi-page sample (L02 is one page).
  const l02 = Object.values(LEASE_BY_ID).find((l) => l.pages.length >= 2 && l.split === "tune")!;
  await page.getByTestId(`preview-${l02.id}`).click();
  const preview = page.getByTestId("sample-preview");
  await expect(preview).toContainText(l02.title);
  await expect(preview).toContainText(`${l02.pages.length} page`);
  await expect(preview).toContainText(l02.summary);
  await expect(preview).toContainText("not shown here");
  // All pages, with boundaries, rendered as text.
  const sheets = page.getByTestId("preview-pages").locator("article");
  await expect(sheets).toHaveCount(l02.pages.length);
  for (let i = 0; i < l02.pages.length; i++) {
    await expect(sheets.nth(i)).toHaveAttribute("aria-label", `Page ${i + 1} of ${l02.pages.length}`);
    await expect(sheets.nth(i)).toContainText(l02.pages[i].split("\n").filter(Boolean).at(-1)!.slice(0, 40));
  }
  await page.getByTestId("preview-page-2").click();
  await expect(page.getByTestId("preview-position")).toHaveText(`Page 2 of ${l02.pages.length}`);
  await page.getByRole("button", { name: "Previous page" }).click();
  await expect(page.getByTestId("preview-position")).toHaveText(`Page 1 of ${l02.pages.length}`);
  // Switch samples and come back: focus returns to the button the user came from.
  await page.getByTestId("preview-back").click();
  await expect(page.getByTestId(`preview-${l02.id}`)).toBeFocused();
  await page.getByTestId("preview-L01").click();
  await expect(page.getByTestId("sample-preview")).toContainText(LEASE_BY_ID.L01.title);
  expect(calls).toEqual([]); // opening, paging and switching made no request at all
  await page.getByTestId("preview-use").click();
  await expect(page.getByRole("heading", { name: "Choose pages and approve" })).toBeVisible();
  await expect(page.getByTestId("estimate-free")).toBeVisible();
  expect(calls.every((c) => c.url === "/api/estimate")).toBe(true);
  // Cancelling makes no review call.
  await page.getByRole("button", { name: "Back", exact: true }).click();
  expect(calls.some((c) => c.url === "/api/review")).toBe(false);
});

test("L02: selected pages are what is analyzed; the estimate is shown before analysis", async ({ page }) => {
  await page.goto("/");
  const calls = track(page);
  await page.getByTestId("sample-L02").click();
  await expect(page.getByTestId("text-analyzed")).toContainText("the sample's built-in text, all");
  await expect(page.getByTestId("estimate-free")).toContainText("No cost");
  await page.getByTestId("analyze").click();
  await expect(page.getByTestId("count-potential_conflict")).toContainText("2");
  await expect(page.getByTestId("partial-disclosure")).toHaveCount(0);
  const review = calls.find((c) => c.url === "/api/review")!;
  expect(JSON.parse(review.body)).toMatchObject({ kind: "sample", sampleId: "L02", pageNumbers: LEASE_BY_ID.L02.pages.map((_, i) => i + 1) });
});

test("30-page document: review pages 1–10, disclosed in the summary, evidence and letter; missing Schedule B withheld", async ({ page }) => {
  await page.goto("/");
  const calls = track(page);
  await page.getByRole("tab", { name: "Paste text" }).click();
  await page.getByLabel("Paste the lease text").fill(longLeasePages().join("\n--- page break ---\n"));
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByTestId("continue").click();
  await expect(page.getByTestId("page-select")).toContainText("30 pages in this document");
  await page.getByTestId("sel-first10").check();
  await expect(page.getByTestId("page-select")).toContainText("10 selected (1–10)");
  await expect(page.getByTestId("missing-context-hint")).toBeVisible();
  await expect(page.getByTestId("text-analyzed")).toContainText("pages 1–10 of 30");
  await expect(page.getByTestId("estimate-free")).toContainText("pages 1–10 of 30");
  await page.getByTestId("analyze").click();

  const sentence = "Reviewed pages 1–10 of 30. Pages 11–30 were not reviewed.";
  await expect(page.getByTestId("partial-disclosure")).toContainText(sentence);
  await expect(page.getByTestId("evidence-partial")).toHaveText(sentence);
  const body = JSON.parse(calls.find((c) => c.url === "/api/review")!.body);
  expect(body.pages.map((p: { number: number }) => p.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  expect(body.totalPages).toBe(30);

  const entry = finding(page, "ENT-001");
  await expect(entry).toHaveAttribute("data-label", "potential_conflict");
  await entry.locator(".finding-head").click();
  await entry.getByTestId("add-to-letter").check();
  await expect(page.getByTestId("letter-text")).toHaveValue(new RegExp(sentence.replace(/[.]/g, "\\.")));

  const dep = finding(page, "DEP-001").filter({ hasText: "Schedule B" }).first();
  await expect(dep).toHaveAttribute("data-label", "no_clear_match");
  await dep.locator(".finding-head").click();
  await expect(dep).toContainText("Schedule B");
});

test("custom page range and empty pages are explicit", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Paste text" }).click();
  const pages = longLeasePages(12);
  await page.getByLabel("Paste the lease text").fill(pages.join("\n--- page break ---\n"));
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByTestId("continue").click();
  await page.getByTestId("sel-custom").check();
  await page.getByTestId("page-range").fill("1-3, 11");
  await page.getByTestId("page-range-apply").click();
  await expect(page.getByTestId("page-select")).toContainText("4 selected (1–3, 11)");
  await page.getByTestId("page-range").fill("40");
  await page.getByTestId("page-range-apply").click();
  await expect(page.getByTestId("page-select").getByRole("alert")).toContainText("between 1 and 12");
  await expect(page.getByTestId("excerpt-2")).toContainText("Entry. The Landlord may enter");
  await page.getByTestId("analyze").click();
  await expect(page.getByTestId("partial-disclosure")).toContainText("Reviewed pages 1–3, 11 of 12. Pages 4–10, 12 were not reviewed.");
});

test("the server rejects a photo transcript whose confirmation no longer matches", async ({ page }) => {
  await page.goto("/");
  const r = await page.request.post("/api/review", {
    data: { kind: "text", source: "photo", consent: true, pages: [{ id: "a", rotation: 0, text: "Calgary, Alberta. 1. Rent. Rent is $1,000 per month." }], confirmation: { confirmed: true, digest: "0".repeat(64) } },
  });
  expect(r.status()).toBe(409);
  expect((await r.json()).error.code).toBe("confirmation_required");
});
