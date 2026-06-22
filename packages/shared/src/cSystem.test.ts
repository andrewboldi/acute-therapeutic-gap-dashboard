import { expect, test } from "vitest";
import { recomputeCSystem, strataRetention } from "./cSystem";
import type { DiseaseNode, TCR } from "./types";

function node(id: string, system: string): DiseaseNode {
  return {
    id,
    name: id,
    system,
    type: "disease",
    burden: { dalys: 100 },
    inclusion: { acute: true, drug_is_frontier: true, not_lifestyle_substitutable: true },
    strata: [{ line_of_therapy: "1L" }],
  };
}

function drug(opts: { biologic?: boolean; biosimilars?: number; shortage?: boolean }) {
  return {
    inn: "d",
    modality: (opts.biologic ? "biologic" : "small_molecule") as TCR["frontier_soc"]["drugs"][number]["modality"],
    patent_status: { orange_book_patents: [], cliff_date: null, sources: [], retrieved: "2026-06-22" },
    generic_status: {
      generic_available: true,
      n_anda_marketed: 5,
      biosimilars_marketed: opts.biosimilars ?? null,
      in_shortage: opts.shortage ?? false,
      sources: [],
      retrieved: "2026-06-22",
    },
  };
}

function tcr(id: string, R: number, opts: { frontierBio?: number; genericShortage?: boolean } = {}): TCR {
  return {
    disease_id: id,
    stratum: { line_of_therapy: "1L" },
    frontier_soc: {
      drugs: [drug({ biologic: opts.frontierBio !== undefined, biosimilars: opts.frontierBio })],
      mechanism_class: "m",
      efficacy: { endpoint: "e", value: 1, comparator: "c0" },
      safety: { key_toxicities: [] },
      status: "guideline_preferred",
      evidence: [{ source_type: "guideline", authority_tier: 1, citation: "g", url: "u", retrieved: "2026-06-22", corpus_tag: "pmc" }],
    },
    generic_best: {
      drugs: [drug({ shortage: opts.genericShortage })],
      mechanism_class: "m",
      efficacy: { endpoint: "e", value: 1, comparator: "c0" },
      safety: { key_toxicities: [] },
      status: "approved",
      evidence: [{ source_type: "rct", authority_tier: 3, citation: "r", url: "u", retrieved: "2026-06-22", corpus_tag: "pmc" }],
    },
    emerging: [],
    gap: { endpoint_compared: "e", efficacy_retention: R, evidence_quality: "head_to_head", gap_class: "NEGLIGIBLE" },
    guideline_anchor: [],
    confidence: null,
    last_verified: "2026-06-22",
    state: "verified",
  };
}

const nodes = new Map([
  ["a", node("a", "Cardio")],
  ["b", node("b", "Onco")],
]);
const weights = new Map([
  ["a", 0.5],
  ["b", 0.5],
]);

test("C_system is the weighted mean of stratum retentions", () => {
  const r = recomputeCSystem([tcr("a", 1.0), tcr("b", 0.5)], nodes, weights, {
    treatBiosimilarsAsGeneric: false,
    excludeShortaged: false,
  });
  expect(r.value).toBeCloseTo(0.75, 6); // 0.5*1.0 + 0.5*0.5
});

test("biosimilar toggle lifts a frontier-biologic stratum toward full retention", () => {
  // disease b: frontier biologic WITH 2 biosimilars, strict R only 0.4
  const strict = recomputeCSystem([tcr("a", 1.0), tcr("b", 0.4, { frontierBio: 2 })], nodes, weights, {
    treatBiosimilarsAsGeneric: false,
    excludeShortaged: false,
  });
  const biosim = recomputeCSystem([tcr("a", 1.0), tcr("b", 0.4, { frontierBio: 2 })], nodes, weights, {
    treatBiosimilarsAsGeneric: true,
    excludeShortaged: false,
  });
  expect(strict.value).toBeCloseTo(0.7, 6); // 0.5*1 + 0.5*0.4
  expect(biosim.value).toBeCloseTo(1.0, 6); // b lifted to 1.0
  expect(biosim.value).toBeGreaterThan(strict.value);
});

test("exclude-shortaged collapses a stratum whose generic-best is in shortage", () => {
  expect(
    strataRetention(tcr("a", 1.0, { genericShortage: true }), {
      treatBiosimilarsAsGeneric: false,
      excludeShortaged: true,
    }),
  ).toBe(0);
  expect(
    strataRetention(tcr("a", 1.0, { genericShortage: true }), {
      treatBiosimilarsAsGeneric: false,
      excludeShortaged: false,
    }),
  ).toBe(1.0);
});

test("no assemblable generic regimen (generic_best=null) → retention 0", () => {
  const t = tcr("a", 1.0);
  t.generic_best = null;
  t.gap = null;
  expect(
    strataRetention(t, { treatBiosimilarsAsGeneric: false, excludeShortaged: false }),
  ).toBe(0);
});

test("perSystem contributions are reported and sorted", () => {
  const r = recomputeCSystem([tcr("a", 1.0), tcr("b", 0.5)], nodes, weights, {
    treatBiosimilarsAsGeneric: false,
    excludeShortaged: false,
  });
  expect(r.perSystem.map((s) => s.system)).toContain("Cardio");
  expect(r.perSystem[0]!.contribution).toBeGreaterThanOrEqual(r.perSystem[1]!.contribution);
});
