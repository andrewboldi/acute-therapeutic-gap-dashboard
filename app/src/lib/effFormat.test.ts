import { expect, test } from "vitest";
import type { GapClass, TCR } from "@acute/shared";
import { comparisonSummary, effShort, shortEndpoint } from "./effFormat";

function tcr(partial: {
  fVal: number | [number, number];
  gVal?: number | [number, number];
  endpoint?: string;
  retention?: number | [number, number];
  gapClass?: GapClass;
  noGeneric?: boolean;
}): TCR {
  const endpoint = partial.endpoint ?? "median overall survival (months)";
  const reg = (value: number | [number, number]) => ({
    drugs: [],
    mechanism_class: "m",
    efficacy: { endpoint, value, comparator: "placebo" },
    safety: { key_toxicities: [] },
    status: "guideline_preferred",
    evidence: [],
  });
  return {
    disease_id: "d",
    stratum: { line_of_therapy: "1L", population: "adult" },
    frontier_soc: reg(partial.fVal),
    generic_best: partial.noGeneric ? null : reg(partial.gVal ?? partial.fVal),
    emerging: [],
    gap: partial.noGeneric
      ? null
      : {
          endpoint_compared: endpoint,
          efficacy_retention: partial.retention ?? 1,
          evidence_quality: "head_to_head",
          gap_class: partial.gapClass ?? "MODERATE",
        },
    guideline_anchor: [],
    confidence: 0.9,
    last_verified: "2026-06-22",
    state: "verified",
  } as TCR;
}

test("shortEndpoint strips parenthetical units and trailing comparator", () => {
  expect(shortEndpoint("median overall survival (months)")).toBe("median overall survival");
  expect(shortEndpoint("ORR (%) vs placebo")).toBe("ORR");
  expect(shortEndpoint("28-day mortality")).toBe("28-day mortality");
});

test("shortEndpoint keeps only the first clause and caps length", () => {
  expect(
    shortEndpoint("Mortality outcome in high-risk PE. Common comparator c0 = anticoagulation"),
  ).toBe("Mortality outcome in high-risk PE");
  expect(shortEndpoint("a".repeat(80)).length).toBeLessThanOrEqual(64);
});

test("effShort renders native unit from the endpoint wording", () => {
  expect(effShort({ endpoint: "median OS (months)", value: 72, comparator: "" })).toBe("72 mo");
  expect(effShort({ endpoint: "remission rate (%)", value: 88, comparator: "" })).toBe("88%");
});

test("comparisonSummary reports retention, gap class and absolute loss", () => {
  const s = comparisonSummary(tcr({ fVal: 72, gVal: 51, retention: 0.71, gapClass: "MODERATE" }));
  expect(s.retentionPct).toBe(71);
  expect(s.gapClass).toBe("MODERATE");
  expect(s.absLoss).toBe(21); // 72 − 51
  expect(s.unit).toBe(" mo");
  expect(s.noGeneric).toBe(false);
});

test("comparisonSummary marks a stratum with no assemblable generic", () => {
  const s = comparisonSummary(tcr({ fVal: 60, noGeneric: true }));
  expect(s.noGeneric).toBe(true);
  expect(s.gapClass).toBe("TRANSFORMATIVE");
  expect(s.retention).toBe(0);
});
