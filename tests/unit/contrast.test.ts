/**
 * WCAG 2.x contrast for every text/background token pair the interface uses, in light and dark
 * themes. Text pairs need 4.5:1 (small text is used for labels and run details).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "..", "..", "src", "app", "globals.css"), "utf8");
const block = (re: RegExp) => Object.fromEntries([...(css.match(re)?.[1] ?? "").matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
const light = block(/:root \{([\s\S]*?)\n\}/);
const dark = { ...light, ...block(/:root:not\(\[data-theme="light"\]\) \{([\s\S]*?)\n {2}\}/) };

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const PAIRS: [string, string][] = [
  ["ink", "paper"], ["ink", "surface"], ["ink-2", "surface"], ["ink-2", "paper"], ["ink-3", "surface"], ["ink-3", "paper"], ["ink-2", "surface-2"],
  ["brand", "surface"], ["brand", "paper"], ["brand-ink", "brand"],
  ["conflict", "conflict-bg"], ["noissue", "noissue-bg"], ["unclear", "unclear-bg"], ["research", "research-bg"], ["danger", "danger-bg"],
  ["ink", "lease-bg"], ["ink", "law-bg"], ["ink-2", "law-bg"],
];

describe.each([["light", light], ["dark", dark]] as const)("%s theme contrast", (_n, t) => {
  it.each(PAIRS)("%s on %s is at least 4.5:1", (fg, bg) => {
    expect(t[fg], `missing token ${fg}`).toBeDefined();
    expect(t[bg], `missing token ${bg}`).toBeDefined();
    expect(ratio(t[fg], t[bg])).toBeGreaterThanOrEqual(4.5);
  });
});
