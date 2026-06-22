import { expect, test } from "vitest";
import type { EvidenceRef, SourceType } from "@acute/shared";
import { bestTier, socState } from "./socState";

const ref = (source_type: SourceType, authority_tier: number): EvidenceRef => ({
  source_type,
  authority_tier: authority_tier as EvidenceRef["authority_tier"],
  citation: `${source_type} src`,
  url: "https://example",
  retrieved: "2026-06-22",
  corpus_tag: "pmc",
});

test("guideline + RCT → verified, best tier 1", () => {
  const s = socState([ref("guideline", 1), ref("rct", 3)]);
  expect(s).toEqual({ state: "verified", best_tier: 1 });
});

test("FDA label alone → verified (tier 2)", () => {
  expect(socState([ref("fda_label", 2)]).state).toBe("verified");
});

test("RCT-only → provisional (no Tier-1/2)", () => {
  expect(socState([ref("rct", 3)])).toEqual({ state: "provisional", best_tier: 3 });
});

test("any preprint backing a SoC cell throws (Axiom 2)", () => {
  expect(() => socState([ref("guideline", 1), ref("preprint", 0)])).toThrow(/tier-0|preprint/i);
});

test("bestTier returns the lowest tier number (highest authority)", () => {
  expect(bestTier([ref("observational", 5), ref("fda_label", 2), ref("rct", 3)])).toBe(2);
  expect(bestTier([])).toBeNull();
});
