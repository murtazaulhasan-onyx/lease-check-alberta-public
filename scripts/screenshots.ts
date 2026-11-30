/**
 * Captures real screenshots of the running app (synthetic fixtures only) into docs/screenshots.
 *
 * Start production servers first (after `npm run build`):
 *   LEASE_CHECK_DEPLOYMENT=local  npx next start -p 3100     # all inputs, fixture provider
 *   LEASE_CHECK_DEPLOYMENT=public npx next start -p 3101     # public demo (optional)
 *   LEASE_CHECK_DEPLOYMENT=local LEASE_CHECK_PROVIDER=anthropic ANTHROPIC_API_KEY= npx next start -p 3102
 *                                                            # AI provider without credentials (optional; no network call)
 * Then: npx tsx scripts/screenshots.ts
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Browser, type Page } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";
const PUBLIC = process.env.PUBLIC_URL ?? "http://127.0.0.1:3101";
const FAILURE = process.env.FAILURE_URL ?? "http://127.0.0.1:3102";
const OUT = join(__dirname, "..", "docs", "screenshots");

async function shot(page: Page, name: string, fullPage = false) {
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(OUT, `${name}.png`), fullPage });
  console.log("saved", name);
}
const sample = async (page: Page, id: string, base = BASE) => {
  await page.goto(base + "/");
  await page.getByTestId(`sample-${id}`).click();
  await page.getByTestId("analyze").click();
  await page.getByTestId("results-heading").waitFor();
};
const open = async (page: Page, rule: string) => {
  const f = page.locator(`[data-testid="finding"][data-rule="${rule}"]`).first();
  await f.locator(".finding-head").click();
  await f.scrollIntoViewIfNeeded();
  return f;
};
const up = async (url: string) => {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
};
const proofL05 = async (page: Page) => {
  const t = page.getByTestId("transcript");
  await page.waitForFunction(() => (document.querySelector("[data-testid=transcript]") as HTMLTextAreaElement)?.value.includes("Security Deposit"), null, { timeout: 120_000 });
  return t;
};

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser: Browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, colorScheme: "light", deviceScaleFactor: 1 });

  await page.goto(BASE + "/");
  await shot(page, "01-home-start-review");
  await page.getByTestId("preview-mark-4-ENT-001").click();
  await page.waitForTimeout(500);
  await page.getByTestId("lease-preview").screenshot({ path: join(OUT, "01b-landing-preview-selected.png") });
  console.log("saved 01b-landing-preview-selected");
  await page.goto(BASE + "/");

  // Photo proofing with OCR (real, in-browser)
  await page.getByTestId("sample-photos-L05").click();
  const t = await proofL05(page);
  await page.locator(".proof-text").scrollIntoViewIfNeeded();
  await shot(page, "02-photo-proofing-ocr");
  await t.fill((await t.inputValue()).replace("$1,300", "$1,800"));
  await page.getByTestId("page-reviewed").check();
  await page.getByRole("button", { name: "Next page" }).click();
  await page.waitForFunction(() => (document.querySelector("[data-testid=transcript]") as HTMLTextAreaElement)?.value.includes("Early Termination"), null, { timeout: 120_000 });
  await page.getByTestId("page-reviewed").check();
  await page.getByTestId("confirm-transcript").check();
  await page.locator(".confirm-card").scrollIntoViewIfNeeded();
  await shot(page, "03-photo-confirmed");
  await page.getByTestId("continue").click();
  await shot(page, "04-privacy-notice");
  await page.getByTestId("analyze").click();
  await page.getByTestId("results-heading").waitFor();
  await open(page, "DEP-001");
  await shot(page, "05-photo-result-corrected-deposit");
  await open(page, "LEAD-BREAK-FEE");
  await shot(page, "06-research-result-lease-break-fee");

  // Grounded flag: lease evidence beside the law and the condition checked
  await sample(page, "L02");
  await shot(page, "07-results-needs-attention-first");
  const dep = await open(page, "DEP-001");
  await shot(page, "08-grounded-flag-evidence-law-condition");
  await dep.getByTestId("add-to-letter").check();
  const d5 = await open(page, "DEP-005");
  await d5.getByTestId("add-to-letter").check();
  await page.getByTestId("letter").scrollIntoViewIfNeeded();
  await shot(page, "09-landlord-letter");

  await sample(page, "L01");
  await shot(page, "10-clean-result-scoped");
  await page.getByTestId("clause-coverage").locator("summary").click();
  await page.getByTestId("coverage").scrollIntoViewIfNeeded();
  await shot(page, "11-coverage-clause-by-clause");

  await sample(page, "L09");
  await shot(page, "12-uncertainty");
  await sample(page, "L12");
  await page.getByTestId("section-no_clear_match").scrollIntoViewIfNeeded();
  await shot(page, "13-paraphrase-misses-visible");

  await page.goto(BASE + "/evaluation");
  await shot(page, "14-evaluation-walkthrough");
  await page.goto(BASE + "/sources");
  await page.getByTestId("coverage-matrix").scrollIntoViewIfNeeded();
  await shot(page, "15-coverage-matrix");

  if (await up(PUBLIC)) {
    const p = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await p.goto(PUBLIC + "/");
    await p.getByTestId("practice-photos-L05").click();
    await proofL05(p);
    await shot(p, "16-public-photo-practice");
  }
  if (await up(FAILURE)) {
    const p = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await sample(p, "L02", FAILURE);
    await shot(p, "17-live-failure-visible");
    await p.getByTestId("fixture-backup").click();
    await p.getByTestId("fixture-result-label").waitFor();
    await shot(p, "18-fixture-backup-labelled");
  }

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await mobile.goto(BASE + "/");
  await shot(mobile, "19-mobile-home");
  await mobile.getByTestId("preview-mark-4-ENT-001").click();
  await mobile.waitForTimeout(600);
  await shot(mobile, "19b-mobile-preview-selected");
  await sample(mobile, "L03");
  await shot(mobile, "20-mobile-results");
  await open(mobile, "ENT-001");
  await shot(mobile, "21-mobile-evidence");

  const dark = await browser.newPage({ viewport: { width: 1440, height: 1000 }, colorScheme: "dark" });
  await sample(dark, "L03");
  await open(dark, "ENT-002");
  await shot(dark, "22-dark-mode-results");
  await browser.close();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
