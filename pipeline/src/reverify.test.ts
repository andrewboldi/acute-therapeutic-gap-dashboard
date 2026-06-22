import { expect, test } from "vitest";
import type { TCR } from "@acute/shared";
import { intervalForSystem, isStale, staleSet } from "./reverify";

function tcr(id: string, lastVerified: string): TCR {
  return {
    disease_id: id,
    stratum: { line_of_therapy: "1L" },
    frontier_soc: {
      drugs: [],
      mechanism_class: "m",
      efficacy: { endpoint: "e", value: 1, comparator: "c0" },
      safety: { key_toxicities: [] },
      status: "guideline_preferred",
      evidence: [{ source_type: "guideline", authority_tier: 1, citation: "g", url: "u", retrieved: "2020-01-01", corpus_tag: "pmc" }],
    },
    generic_best: null,
    emerging: [],
    gap: null,
    guideline_anchor: [],
    confidence: 1,
    last_verified: lastVerified,
    state: "verified",
  };
}

const NOW = new Date("2026-06-22T00:00:00Z");

test("intervals: oncology/antimicrobial yearly, stable emergency 3-yearly", () => {
  expect(intervalForSystem("Oncologic emergency")).toBe(365);
  expect(intervalForSystem("Infectious")).toBe(365);
  expect(intervalForSystem("Cardiovascular")).toBe(1095);
});

test("a 2-year-old oncology record is stale", () => {
  expect(isStale(tcr("tls", "2024-01-01"), NOW, "Oncologic emergency")).toBe(true);
});

test("a 1-year-old stable-emergency record is NOT stale", () => {
  expect(isStale(tcr("stroke", "2025-09-01"), NOW, "Cerebrovascular")).toBe(false);
});

test("staleSet returns due records with age + interval", () => {
  const set = staleSet(
    [tcr("a", "2024-01-01"), tcr("b", "2026-05-01")],
    NOW,
    () => "Infectious",
  );
  expect(set.map((s) => s.tcr.disease_id)).toEqual(["a"]);
  expect(set[0]!.ageDays).toBeGreaterThan(365);
});
