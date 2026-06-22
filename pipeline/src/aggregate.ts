// Coverage audit — honest accounting of what is built vs flagged (P1 reframed:
// zero silent gaps). Every in-scope node is either built or visibly unbuilt.
import type { CellState, Coverage, DiseaseNode, TCR } from "@acute/shared";

export function coverage(nodes: DiseaseNode[], tcrs: TCR[]): Coverage {
  const builtIds = new Set(tcrs.map((t) => t.disease_id));
  const byState: Record<CellState, number> = {
    verified: 0,
    review: 0,
    provisional: 0,
    unverifiable: 0,
  };
  for (const t of tcrs) byState[t.state] += 1;
  const unbuilt = nodes
    .filter((n) => !builtIds.has(n.id))
    .map((n) => ({ id: n.id, name: n.name }));
  return {
    total_nodes: nodes.length,
    built_nodes: builtIds.size,
    total_tcrs: tcrs.length,
    byState,
    unbuilt,
  };
}
