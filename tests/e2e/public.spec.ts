import { expect, test } from "@playwright/test";

test("public demo: synthetic samples only, enforced in UI and at the server", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByTestId("public-banner")).toBeVisible();
  await page.getByRole("tab", { name: "Paste text" }).click();
  await expect(page.getByText("Not available in the public demo.")).toBeVisible();
  await expect(page.getByLabel("Paste the lease text")).toHaveCount(0);
  await expect(page.locator('[data-testid^="sample-photos-"]')).toHaveCount(0);

  const res = await request.post("/api/review", { data: { kind: "text", source: "paste", consent: true, pages: [{ id: "a", rotation: 0, text: "Calgary, Alberta. 1. Rent. Rent is $1 per month." }] } });
  expect(res.status()).toBe(403);

  await page.getByRole("tab", { name: "Example leases" }).click();
  await page.getByTestId("sample-L03").click();
  await page.getByTestId("analyze").click();
  await expect(page.getByTestId("count-potential_conflict")).toContainText("3");
});

test("evaluation walkthrough shows expected vs measured with versions", async ({ page }) => {
  await page.goto("/evaluation");
  await expect(page.getByTestId("eval-mode")).toContainText("Fixture-mode run");
  await expect(page.getByTestId("eval-mode")).toContainText("rules-2026-11-20.1");
  await expect(page.getByTestId("eval-L01")).toContainText("false alarms 0");
  await expect(page.getByTestId("eval-L09")).toBeVisible();
  // AI model results are reported separately from fixture results.
  await expect(page.getByTestId("model-run")).toContainText("claude-sonnet-5-5");
  await expect(page.getByTestId("model-run")).toContainText("21 / 22");
  await expect(page.getByTestId("model-run")).toContainText("Fixture, BM25 retrieval");
});

test("public demo: L05 photo-proofing practice runs in the browser and sends only the sample ID", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/");
  const sent: string[] = [];
  page.on("request", (r) => r.url().includes("/api/") && sent.push(r.postData() ?? ""));
  await page.getByTestId("practice-photos-L05").click();
  await expect(page.getByTestId("practice-note")).toBeVisible();
  const transcript = page.getByTestId("transcript");
  await expect(transcript).toHaveValue(/Security Deposit/, { timeout: 120_000 });
  await transcript.fill((await transcript.inputValue()).replace("$1,300", "$1,800") + "\nPRIVATE EDIT THAT MUST NOT BE SENT");
  await page.getByTestId("page-reviewed").check();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(transcript).toHaveValue(/Early Termination/, { timeout: 120_000 });
  await page.getByTestId("page-reviewed").check();
  await page.getByTestId("confirm-transcript").check();
  await page.getByTestId("continue").click();
  await expect(page.getByTestId("text-analyzed")).toContainText("the built-in L05 transcript (the canonical sample text)");
  await expect(page.getByTestId("estimate-free")).toBeVisible();
  const [req] = await Promise.all([page.waitForRequest("**/api/review"), page.getByTestId("analyze").click()]);
  const body = req.postDataJSON();
  expect(body).toEqual({ kind: "sample", sampleId: "L05", pageNumbers: [1, 2] });
  expect(sent.length).toBeGreaterThanOrEqual(2); // estimate + review
  for (const s of sent) expect(s).not.toContain("PRIVATE EDIT");
  await expect(page.getByTestId("practice-result-note")).toBeVisible();
  await expect(page.locator('[data-testid="finding"][data-rule="DEP-001"]')).toHaveCount(1);
});
