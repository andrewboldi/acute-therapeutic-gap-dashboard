import { expect, test } from "vitest";
import type { DiseaseNode, EvidenceRef } from "@acute/shared";
import { attachBurden, burdenQueue, computeWeights } from "./burden";

const ev: EvidenceRef = {
  source_type: "systematic_review",
  authority_tier: 4,
  citation: "GBD 2021",
  url: "https://example/gbd",
  retrieved: "2026-06-22",
  corpus_tag: "gbd",
};

function n(id: string): DiseaseNode {
  return {
    id,
    name: id,
    system: "x",
    type: "disease",
    burden: { dalys: null, unverified: true },
    inclusion: { acute: true, drug_is_frontier: true, not_lifestyle_substitutable: true },
    strata: [{ line_of_therapy: "1L" }],
  };
}

test("weights sum to 1 over nodes with DALYs; null-DALY node weight 0", () => {
  const nodes = attachBurden([n("a"), n("b"), n("c")], {
    a: { dalys: 100, evidence: ev },
    b: { dalys: 300, evidence: ev },
  });
  const w = computeWeights(nodes);
  const sum = [...w.values()].reduce((s, x) => s + x, 0);
  expect(sum).toBeCloseTo(1, 9);
  expect(w.get("a")).toBeCloseTo(0.25, 9);
  expect(w.get("b")).toBeCloseTo(0.75, 9);
  expect(w.get("c")).toBe(0);
});

test("null-DALY node sorts last in the burden queue", () => {
  const nodes = attachBurden([n("a"), n("b"), n("c")], {
    a: { dalys: 100, evidence: ev },
    b: { dalys: 300, evidence: ev },
  });
  expect(burdenQueue(nodes).map((x) => x.id)).toEqual(["b", "a", "c"]);
});

test("attachBurden marks verified nodes unverified=false and keeps cited evidence", () => {
  const [node] = attachBurden([n("a")], { a: { dalys: 100, mortality: 5, evidence: ev } });
  expect(node!.burden.unverified).toBe(false);
  expect(node!.burden.evidence?.citation).toBe("GBD 2021");
  expect(node!.burden.mortality).toBe(5);
});

test("all-null table yields all-zero weights (no crash, no fabrication)", () => {
  const nodes = attachBurden([n("a"), n("b")], {});
  const w = computeWeights(nodes);
  expect([...w.values()]).toEqual([0, 0]);
});
