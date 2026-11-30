/**
 * Screenshots and overflow checks for the sample preview, page selection and cost approval, and
 * partial-review results, at desktop and 390 px, light and dark, with reduced motion.
 *   FIXTURE_URL=http://127.0.0.1:3100 PAID_URL=http://127.0.0.1:3102 OUT_DIR=<dir> npx tsx scripts/ui-approval-preview.ts
 * PAID_URL is a server with the AI provider selected and NO key (estimates only; no model call).
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "@playwright/test";
import { longLeasePages } from "../tests/fixtures/long-lease";

const FIX = process.env.FIXTURE_URL ?? "http://127.0.0.1:3100";
const PAID = process.env.PAID_URL ?? "http://127.0.0.1:3102";
const OUT = process.env.OUT_DIR ?? join(__dirname, "..", "test-results", "ui-approval");

const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function pasteLong(page: Page) {
  await page.getByRole("tab", { name: "Paste text" }).click();
  await page.getByLabel("Paste the lease text").fill(longLeasePages().join("\n--- page break ---\n"));
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByTestId("continue").click();
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const report: string[] = [];
  for (const scheme of ["light", "dark"] as const)
    for (const [w, h, tag] of [[1440, 1000, "desktop"], [390, 844, "mobile"]] as const) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme, reducedMotion: "reduce" });
      const page = await ctx.newPage();
      const name = (s: string) => join(OUT, `${tag}-${scheme}-${s}.png`);

      await page.goto(FIX + "/");
      await page.getByTestId("preview-L05").click();
      await page.getByTestId("sample-preview").screenshot({ path: name("1-sample-preview") });
      report.push(`${tag}/${scheme} preview overflow ${await overflow(page)}px`);

      await page.getByTestId("preview-use").click();
      await page.getByTestId("estimate-free").waitFor();
      await page.locator("section[aria-labelledby='step-h']").screenshot({ path: name("2-approve-fixture") });

      const paid = await ctx.newPage();
      await paid.goto(PAID + "/");
      await paid.getByTestId("sample-L02").click();
      await paid.getByTestId("estimate-paid").waitFor();
      await paid.locator("section[aria-labelledby='step-h']").screenshot({ path: name("3-approve-paid") });
      report.push(`${tag}/${scheme} paid approval overflow ${await overflow(paid)}px`);

      await paid.goto(PAID + "/");
      await pasteLong(paid);
      await paid.getByTestId("over-limit").waitFor();
      await paid.locator("section[aria-labelledby='step-h']").screenshot({ path: name("4-over-limit") });
      report.push(`${tag}/${scheme} over-limit overflow ${await overflow(paid)}px`);

      await page.goto(FIX + "/");
      await pasteLong(page);
      await page.getByTestId("sel-first10").check();
      await page.getByTestId("estimate-free").waitFor();
      await page.getByTestId("analyze").click();
      await page.getByTestId("partial-disclosure").waitFor();
      await page.screenshot({ path: name("5-partial-results"), fullPage: true });
      report.push(`${tag}/${scheme} partial results overflow ${await overflow(page)}px`);
      await ctx.close();
    }

  // Keyboard: open a preview, page with the navigator, use the sample, reach Analyze.
  const kb = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
  await kb.goto(FIX + "/");
  await kb.getByTestId("preview-L05").focus();
  await kb.keyboard.press("Enter");
  const focused = await kb.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
  report.push(`keyboard: after opening the preview, focus is on ${focused}`);
  await kb.getByTestId("preview-page-2").focus();
  await kb.keyboard.press("Enter");
  report.push(`keyboard: page 2 -> ${await kb.getByTestId("preview-position").textContent()}; focused ${await kb.evaluate(() => document.activeElement?.getAttribute("aria-label"))}`);
  await browser.close();
  console.log(report.join("\n"));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
