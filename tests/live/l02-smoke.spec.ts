import { expect, test } from "@playwright/test";
import { LEASE_BY_ID } from "../../src/fixtures/leases";

/**
 * One review of synthetic sample L02 through the real UI. In live mode this makes one paid
 * Sonnet 5.5 call and proves the UI (not just the eval CLI) used the model.
 */
const rehearsal = process.env.LIVE_SMOKE_REHEARSAL === "1";
const LEASE = LEASE_BY_ID.L02.pages.join("\n").replace(/\s+/g, " ");

test(`L02 ${rehearsal ? "REHEARSAL (fixture mode, no AI, no cost)" : "LIVE (claude-sonnet-5-5)"}`, async ({ page }) => {
  await page.goto("/");
  if (rehearsal) await expect(page.getByTestId("fixture-banner")).toBeVisible();
  else await expect(page.getByTestId("live-banner")).toContainText("claude-sonnet-5-5");

  await page.getByTestId("sample-L02").click();
  await expect(page.getByText(rehearsal ? "Nothing is sent to an AI provider" : "Anthropic's API (claude-sonnet-5-5)")).toBeVisible();
  await page.getByTestId("analyze").click();
  await expect(page.getByTestId("results-heading")).toHaveText("Deposit over the limit");

  // Mode is labelled exactly; a failure would show state-failed instead of results.
  await expect(page.getByTestId("state-failed")).toHaveCount(0);
  if (rehearsal) await expect(page.getByTestId("fixture-result-label")).toContainText("Fixture mode");
  else {
    await expect(page.getByTestId("live-result-label")).toContainText("AI-assisted");
    await expect(page.getByTestId("live-result-label")).toContainText("claude-sonnet-5-5");
    await expect(page.getByTestId("fixture-result-label")).toHaveCount(0);
  }

  // The two expected validated findings, and no others.
  const conflicts = page.locator('[data-testid="finding"][data-label="potential_conflict"]');
  await expect(conflicts).toHaveCount(2);
  for (const [rule, cite, official] of [
    ["DEP-001", "RTA s. 43", "A landlord shall not require a tenant to provide a security deposit that is greater than one month’s rent"],
    ["DEP-005", "RTA s. 45", "interest"],
  ]) {
    const f = page.locator(`[data-testid="finding"][data-rule="${rule}"][data-clause="3"]`);
    await expect(f).toHaveAttribute("data-label", "potential_conflict");
    await expect(f).toHaveAttribute("data-origin", "rule");
    await f.locator(".finding-head").click();
    // Exact lease excerpts: every quote shown must be verbatim text from the confirmed lease.
    const quotes = await f.locator("blockquote.evidence").allInnerTexts();
    expect(quotes.length).toBeGreaterThan(0);
    for (const q of quotes) expect(LEASE).toContain(q.replace(/\s+/g, " ").trim());
    // Official citations from the verified index, with the King's Printer link.
    const law = f.getByLabel("From Alberta law");
    await expect(law).toContainText(cite);
    await expect(law).toContainText(official);
    await expect(law.getByRole("link", { name: /Residential Tenancies Act/ })).toHaveAttribute("href", /kings-printer\.alberta\.ca/);
    await f.locator(".finding-head").click();
  }

  // Provision-level grounding: s. 43(1) itself was retrieved for clause 3, and the deposit-limit
  // finding cites it without any grounding downgrade.
  const dep = page.locator('[data-testid="finding"][data-rule="DEP-001"][data-clause="3"]');
  await dep.locator(".finding-head").click();
  await expect(dep.getByLabel("From Alberta law")).toContainText("s. 43(1):");
  await expect(dep.getByLabel("What was checked")).toContainText("RTA s. 43(1)");
  await expect(dep.locator(".validation-notes")).toHaveCount(0);
  await dep.locator(".finding-head").click();
  await page.getByTestId("clause-coverage").locator("summary").click();
  const clause3Law = await page.getByTestId("clause-coverage").locator("tbody tr").evaluateAll((rows) => {
    const row = rows.find((r) => /^3\b/.test((r.querySelector("td")?.textContent ?? "").trim()));
    return row?.querySelectorAll("td")[2]?.textContent ?? "";
  });
  console.log(`\nCLAUSE 3 RETRIEVED LAW: ${clause3Law}\n`);
  expect(clause3Law).toContain("RTA s. 43(1)");

  // Run details record the model and usage; print the measured cost for the evidence log.
  await page.getByTestId("run-details").locator("summary").click();
  const details = await page.getByTestId("run-details").innerText();
  expect(details).not.toMatch(/cited RTA-s43\(1\), which wasn't supplied/);
  if (rehearsal) expect(details).toContain("Fixture mode");
  else {
    expect(details).toContain("Provider anthropic");
    expect(details).toMatch(/model claude-sonnet-5-5/);
    expect(details).toMatch(/tokens \d+ in \/ \d+ out/);
    expect(details).toMatch(/est\. \$0\.0\d{3}/);
  }
  console.log(`\nRUN DETAILS: ${details.replace(/\s+/g, " ")}\n`);
});
