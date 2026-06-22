import { expect, test } from "vitest";
import { cConfidence, decayFor } from "./confidence";

test("full concurrence, tier-1, fresh source → 1.0", () => {
  expect(
    cConfidence({ tier_weight: 1.0, n_concur: 3, n_sources: 3, source_age_years: 0, lambda: 0.1 }),
  ).toBeCloseTo(1.0, 6);
});

test("half concurrence halves confidence", () => {
  const full = cConfidence({ tier_weight: 1, n_concur: 2, n_sources: 2, source_age_years: 0, lambda: 0.1 });
  const half = cConfidence({ tier_weight: 1, n_concur: 1, n_sources: 2, source_age_years: 0, lambda: 0.1 });
  expect(half).toBeCloseTo(full / 2, 6);
});

test("older source lowers confidence monotonically via decay", () => {
  const fresh = cConfidence({ tier_weight: 1, n_concur: 1, n_sources: 1, source_age_years: 0, lambda: 0.3 });
  const old = cConfidence({ tier_weight: 1, n_concur: 1, n_sources: 1, source_age_years: 5, lambda: 0.3 });
  expect(old).toBeLessThan(fresh);
  expect(old).toBeCloseTo(Math.exp(-1.5), 6);
});

test("zero sources → zero confidence (no agreement, fail-closed)", () => {
  expect(
    cConfidence({ tier_weight: 1, n_concur: 0, n_sources: 0, source_age_years: 0, lambda: 0.1 }),
  ).toBe(0);
});

test("decayFor picks fast decay for oncology/infectious, slow for stable", () => {
  expect(decayFor("Oncologic emergency")).toBe(0.35);
  expect(decayFor("Infectious")).toBe(0.3);
  expect(decayFor("Cardiovascular")).toBe(0.1);
});
