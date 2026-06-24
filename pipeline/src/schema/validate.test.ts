import { expect, test } from "vitest";
import type { EvidenceRef } from "@acute/shared";
import { nodeFromRaw } from "../finalize";
import { makeEvidenceRef, validateTCR } from "./validate";

const guidelineRef = makeEvidenceRef({
  source_type: "guideline",
  authority_tier: 1,
  citation: "AHA/ASA 2019 Acute Ischemic Stroke",
  url: "https://example/guideline",
  retrieved: "2026-06-22",
  corpus_tag: "pmc",
});

function regimen(evidence: EvidenceRef[]) {
  return {
    drugs: [
      {
        inn: "epinephrine",
        modality: "small_molecule" as const,
        patent_status: {
          orange_book_patents: [],
          cliff_date: "2005-01-01",
          sources: [],
          retrieved: "2026-06-22",
        },
        generic_status: {
          generic_available: true,
          n_anda_marketed: 8,
          biosimilars_marketed: 0,
          in_shortage: false,
          sources: [],
          retrieved: "2026-06-22",
        },
      },
    ],
    mechanism_class: "alpha/beta adrenergic agonist",
    efficacy: { endpoint: "survival", value: 1, comparator: "no treatment" },
    safety: { key_toxicities: [] },
    status: "guideline_preferred" as const,
    evidence,
  };
}

function tcrFixture(opts: { frontierEvidence: EvidenceRef[] }) {
  return {
    disease_id: "anaphylaxis",
    stratum: { line_of_therapy: "1L" },
    frontier_soc: regimen(opts.frontierEvidence),
    generic_best: regimen([guidelineRef]),
    emerging: [],
    gap: {
      endpoint_compared: "survival",
      efficacy_retention: 1,
      evidence_quality: "head_to_head" as const,
      gap_class: "NEGLIGIBLE" as const,
    },
    guideline_anchor: [guidelineRef],
    confidence: 0.9,
    last_verified: "2026-06-22",
    state: "verified" as const,
  };
}

test("rejects a naked frontier cell (no EvidenceRef) — Axiom 4", () => {
  expect(() => validateTCR(tcrFixture({ frontierEvidence: [] }))).toThrow(
    /EvidenceRef|naked/,
  );
});

test("rejects a preprint in frontier_soc (tier-0 barred) — Axiom 2", () => {
  const preprint = makeEvidenceRef({
    source_type: "preprint",
    authority_tier: 0,
    citation: "medRxiv 2026 preprint",
    url: "https://example/preprint",
    retrieved: "2026-06-22",
    corpus_tag: "medrxiv",
  });
  expect(() => validateTCR(tcrFixture({ frontierEvidence: [preprint] }))).toThrow(
    /tier-0|preprint|SoC/i,
  );
});

test("accepts a well-formed TCR", () => {
  const tcr = validateTCR(tcrFixture({ frontierEvidence: [guidelineRef] }));
  expect(tcr.frontier_soc.evidence.length).toBeGreaterThan(0);
  expect(tcr.last_verified).toMatch(/^\d{4}-\d{2}-\d{2}/);
  expect(tcr.state).toBe("verified");
});

test("rejects malformed enum values via zod", () => {
  const bad = tcrFixture({ frontierEvidence: [guidelineRef] }) as Record<string, unknown>;
  bad.state = "bogus";
  expect(() => validateTCR(bad)).toThrow();
});

test("accepts and round-trips a valid absolute_efficacy tier", () => {
  const fixture = tcrFixture({ frontierEvidence: [guidelineRef] });
  (fixture.frontier_soc as Record<string, unknown>).absolute_efficacy = {
    tier: "disease_modifying",
    note: "halts progression in pivotal RCTs",
    evidence: guidelineRef,
  };
  const tcr = validateTCR(fixture);
  expect(tcr.frontier_soc.absolute_efficacy?.tier).toBe("disease_modifying");
  expect(tcr.frontier_soc.absolute_efficacy?.note).toMatch(/progression/);
});

test("rejects an invalid absolute_efficacy tier", () => {
  const fixture = tcrFixture({ frontierEvidence: [guidelineRef] });
  (fixture.frontier_soc as Record<string, unknown>).absolute_efficacy = { tier: "miraculous" };
  expect(() => validateTCR(fixture)).toThrow();
});

test("absolute_efficacy is optional — absent and null both pass (fail-closed)", () => {
  // absent → undefined
  const noField = validateTCR(tcrFixture({ frontierEvidence: [guidelineRef] }));
  expect(noField.frontier_soc.absolute_efficacy).toBeUndefined();

  // explicit null is preserved (unclassified, not a guess)
  const withNull = tcrFixture({ frontierEvidence: [guidelineRef] });
  (withNull.frontier_soc as Record<string, unknown>).absolute_efficacy = null;
  const parsed = validateTCR(withNull);
  expect(parsed.frontier_soc.absolute_efficacy).toBeNull();
});

test("regimen.mechanism_explained validates and round-trips", () => {
  const fixture = tcrFixture({ frontierEvidence: [guidelineRef] });
  (fixture.frontier_soc as Record<string, unknown>).mechanism_explained =
    "Adrenaline reverses the airway swelling and low blood pressure of anaphylaxis within minutes.";
  const tcr = validateTCR(fixture);
  expect(tcr.frontier_soc.mechanism_explained).toMatch(/Adrenaline reverses/);
});

test("regimen.mechanism_explained is optional — absent → undefined, null tolerated", () => {
  // absent
  const noField = validateTCR(tcrFixture({ frontierEvidence: [guidelineRef] }));
  expect(noField.frontier_soc.mechanism_explained).toBeUndefined();

  // explicit null coerces to undefined (agents emit null for "not applicable")
  const withNull = tcrFixture({ frontierEvidence: [guidelineRef] });
  (withNull.frontier_soc as Record<string, unknown>).mechanism_explained = null;
  const parsed = validateTCR(withNull);
  expect(parsed.frontier_soc.mechanism_explained).toBeUndefined();
});

test("node.description flows from the raw node block into the built DiseaseNode", () => {
  const description =
    "Asthma is reversible airway narrowing driven by chronic bronchial inflammation.";
  const node = nodeFromRaw({
    disease_id: "asthma",
    node: { name: "Asthma", system: "Respiratory", description, chronicity: "chronic", lifestyle_modifiable: false },
    tcrs: [],
  });
  expect(node.description).toBe(description);
  // confirm the app-facing fields keep passing through alongside description
  expect(node.chronicity).toBe("chronic");
  expect(node.lifestyle_modifiable).toBe(false);
});

test("node.description is optional — absent → undefined in the built node", () => {
  const node = nodeFromRaw({
    disease_id: "asthma",
    node: { name: "Asthma", system: "Respiratory" },
    tcrs: [],
  });
  expect(node.description).toBeUndefined();
});
