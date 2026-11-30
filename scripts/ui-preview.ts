/**
 * Quick visual and accessibility preview of key screens for design review.
 *   BASE_URL=http://127.0.0.1:3100 OUT_DIR=<dir> npx tsx scripts/ui-preview.ts
 * Reports horizontal overflow, the focus order of the landing preview, and reduced-motion transforms.
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";
const OUT = process.env.OUT_DIR ?? join(__dirname, "..", "test-results", "ui-preview");

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  for (const [w, h, tag] of [[1440, 1000, "desktop"], [390, 844, "mobile"]] as const) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await page.goto(BASE + "/");
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: join(OUT, `${tag}-home.png`) });
    await page.getByTestId("preview-mark-4-ENT-001").click();
    await page.waitForTimeout(500);
    await page.getByTestId("lease-preview").screenshot({ path: join(OUT, `${tag}-preview-selected.png`) });
    const overflowHome = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await page.getByTestId("cta-sample").click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(OUT, `${tag}-after-cta.png`) });
    await page.getByTestId("sample-L02").click();
    await page.getByTestId("analyze").click();
    await page.getByTestId("results-heading").waitFor();
    await page.locator('[data-testid="finding"][data-rule="DEP-001"] .finding-head').click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(OUT, `${tag}-results.png`), fullPage: true });
    const overflowResults = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    console.log(tag, "overflow home/results px:", overflowHome, overflowResults);
  }
  // Keyboard: Tab into the preview and select a clause with Enter.
  const kb = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await kb.goto(BASE + "/");
  const order: string[] = [];
  for (let i = 0; i < 14; i++) {
    await kb.keyboard.press("Tab");
    order.push(await kb.evaluate(() => (document.activeElement as HTMLElement)?.dataset.testid || (document.activeElement as HTMLElement)?.textContent?.trim().slice(0, 24) || ""));
  }
  console.log("tab order:", order.join(" > "));
  const mark = kb.getByTestId("preview-mark-3-DEP-001");
  await mark.focus();
  await kb.keyboard.press("Enter");
  console.log("keyboard select:", await mark.getAttribute("aria-pressed"), "|", (await kb.getByTestId("preview-detail").innerText()).slice(0, 60).replace(/\s+/g, " "));
  // Reduced motion: the paper must be flat.
  const rm = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
  await rm.goto(BASE + "/");
  console.log("reduced-motion paper transform:", await rm.locator(".paper-stack").evaluate((el) => getComputedStyle(el).transform));
  const full = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await full.goto(BASE + "/");
  console.log("default paper transform:", await full.locator(".paper-stack").evaluate((el) => getComputedStyle(el).transform));
  await browser.close();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
