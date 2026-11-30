import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LEASE_BY_ID } from "../../src/fixtures/leases";
import { runReview } from "../../src/lib/pipeline";
import { createFixtureProvider, type FixtureFault } from "../../src/lib/providers/fixture";
import type { LeasePage, RetrievalMode } from "../../src/lib/types";

export const pagesOf = (id: string): LeasePage[] => LEASE_BY_ID[id].pages.map((text, i) => ({ number: i + 1, text }));
export const textPages = (...texts: string[]): LeasePage[] => texts.map((text, i) => ({ number: i + 1, text }));
export const review = (pages: LeasePage[], fault: FixtureFault = "none", mode: RetrievalMode = "bm25") =>
  runReview(pages, { provider: createFixtureProvider(fault), mode, timeoutMs: 300 });
export const answerKey = JSON.parse(readFileSync(join(__dirname, "../../eval/answer-key.json"), "utf8"));
export const ALBERTA = "Premises: Unit 1, 1 Test Street, Calgary, Alberta. Residential tenancy.";
