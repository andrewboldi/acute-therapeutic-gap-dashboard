// §7 — Burden weighting. w_i = D_i / Σ D_j, Σ w_i = 1. Drives the research-queue
// priority (Axiom 6) and the C_system rollup. DALYs are never fabricated: a node
// with no verified figure gets weight 0 and sorts last, visibly flagged.
import type { DiseaseNode, EvidenceRef } from "@acute/shared";

export interface DalyDatum {
  dalys: number;
  mortality?: number;
  evidence: EvidenceRef; // cited source (GBD or published estimate)
}

/** Attach cited burden figures; nodes absent from the table stay unverified. */
export function attachBurden(
  nodes: DiseaseNode[],
  table: Record<string, DalyDatum>,
): DiseaseNode[] {
  return nodes.map((n) => {
    const d = table[n.id];
    if (!d) return { ...n, burden: { dalys: null, unverified: true } };
    return {
      ...n,
      burden: {
        dalys: d.dalys,
        mortality: d.mortality ?? null,
        evidence: d.evidence,
        unverified: false,
      },
    };
  });
}

/** Normalized burden weights. Null-DALY nodes → 0. Σ over verified nodes = 1. */
export function computeWeights(nodes: DiseaseNode[]): Map<string, number> {
  const total = nodes.reduce((s, n) => s + (n.burden.dalys ?? 0), 0);
  const weights = new Map<string, number>();
  for (const n of nodes) {
    const d = n.burden.dalys;
    weights.set(n.id, total > 0 && d != null ? d / total : 0);
  }
  return weights;
}

/** Descending by DALYs; unverified (null) nodes sort last. */
export function burdenQueue(nodes: DiseaseNode[]): DiseaseNode[] {
  return [...nodes].sort((a, b) => (b.burden.dalys ?? -1) - (a.burden.dalys ?? -1));
}
