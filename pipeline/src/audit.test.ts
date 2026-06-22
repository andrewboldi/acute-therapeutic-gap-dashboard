import { expect, test } from "vitest";
import type { EvidenceRef, TCR } from "@acute/shared";
import { auditDoD } from "./audit";

const gl: EvidenceRef = { source_type: "guideline", authority_tier: 1, citation: "g 2020", url: "u", retrieved: "2026-06-22", corpus_tag: "pmc" };
const pre: EvidenceRef = { source_type: "preprint", authority_tier: 0, citation: "p", url: "u", retrieved: "2026-06-22", corpus_tag: "medrxiv" };

function reg(evidence: EvidenceRef[], available: boolean | null = true) {
  return {
    drugs: [
      {
        inn: "d",
        modality: "small_molecule" as const,
        patent_status: { orange_book_patents: [], cliff_date: null, sources: [], retrieved: "2026-06-22" },
        generic_status: {
          generic_available: available,
          n_anda_marketed: available ? 5 : null,
          biosimilars_marketed: null,
          in_shortage: false,
          sources: [],
          retrieved: "2026-06-22",
        },
      },
    ],
    mechanism_class: "m",
    efficacy: { endpoint: "e", value: 1, comparator: "c0" },
    safety: { key_toxicities: [] },
    status: "guideline_preferred" as const,
    evidence,
  };
}

function tcr(over: Partial<TCR> = {}): TCR {
  return {
    disease_id: "x",
    stratum: { line_of_therapy: "1L" },
    frontier_soc: reg([gl]),
    generic_best: reg([gl]),
    emerging: [],
    gap: { endpoint_compared: "e", efficacy_retention: 1, evidence_quality: "head_to_head", gap_class: "NEGLIGIBLE" },
    guideline_anchor: [gl],
    confidence: 0.9,
    last_verified: "2026-06-22",
    state: "verified",
    ...over,
  };
}

test("a clean record passes all DoD obligations", () => {
  const r = auditDoD([tcr()]);
  expect(r.passed).toBe(true);
});

test("P2: tier-0 in a SoC cell is caught", () => {
  const r = auditDoD([tcr({ frontier_soc: reg([gl, pre]) })]);
  expect(r.p2_no_tier0_soc).toBe(false);
  expect(r.violations.some((x) => x.startsWith("P2"))).toBe(true);
});

test("P4: null confidence is caught", () => {
  expect(auditDoD([tcr({ confidence: null })]).p4_gap_and_confidence).toBe(false);
});

test("P5: verified state with an unverifiable generic component is caught", () => {
  const r = auditDoD([tcr({ generic_best: reg([gl], null), state: "verified" })]);
  expect(r.p5_unverifiable_flagged).toBe(false);
});

test("a record with no generic_best (no assemblable generic) still passes", () => {
  const r = auditDoD([tcr({ generic_best: null, gap: null })]);
  expect(r.passed).toBe(true);
});
