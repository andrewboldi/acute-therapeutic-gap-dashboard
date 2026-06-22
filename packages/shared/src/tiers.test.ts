import { expect, test } from "vitest";
import { TIER_WEIGHTS, classifySource, socEligibility } from "./tiers";

test("tier-1 guideline weight is 1.0", () => {
  expect(classifySource("guideline")).toEqual({ tier: 1, weight: 1.0 });
});

test("fda_label is tier 2 weight 0.9", () => {
  expect(classifySource("fda_label")).toEqual({ tier: 2, weight: 0.9 });
});

test("preprint is tier 0 weight 0 and barred from SoC", () => {
  expect(classifySource("preprint")).toEqual({ tier: 0, weight: 0 });
  expect(socEligibility(0)).toBe("barred");
});

test("rct-only evidence is provisional for SoC", () => {
  expect(classifySource("rct").tier).toBe(3);
  expect(socEligibility(3)).toBe("provisional");
});

test("guideline and label are SoC-ok", () => {
  expect(socEligibility(1)).toBe("ok");
  expect(socEligibility(2)).toBe("ok");
});

test("tier weights are monotonic 1>2>3>4>5 and 0 is zero", () => {
  expect(TIER_WEIGHTS[1]).toBeGreaterThan(TIER_WEIGHTS[2]);
  expect(TIER_WEIGHTS[2]).toBeGreaterThan(TIER_WEIGHTS[3]);
  expect(TIER_WEIGHTS[3]).toBeGreaterThan(TIER_WEIGHTS[4]);
  expect(TIER_WEIGHTS[4]).toBeGreaterThan(TIER_WEIGHTS[5]);
  expect(TIER_WEIGHTS[0]).toBe(0);
});
