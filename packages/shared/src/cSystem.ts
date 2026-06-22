// §7 — C_system = Σ w_i · R_i⋆, the burden-weighted fraction of standard of care
// that survives generic-only. Shared by the pipeline (baseline) and the app's
// Formulary Simulator (live under the toggles) so the math is identical.
import type { CSystemResult, SystemContribution } from "./dashboard";
import type { DiseaseNode, Modality, TCR } from "./types";

export interface CSystemOpts {
  treatBiosimilarsAsGeneric: boolean;
  excludeShortaged: boolean;
}

const isBio = (m: Modality) => m === "biologic" || m === "cell_gene";

export function midpointR(r: number | [number, number] | undefined | null): number | null {
  if (r == null) return null;
  return Array.isArray(r) ? (r[0] + r[1]) / 2 : r;
}

/** Frontier regimen is a biologic that HAS a marketed biosimilar. */
export function frontierHasMarketedBiosimilar(tcr: TCR): boolean {
  return tcr.frontier_soc.drugs.some(
    (d) => isBio(d.modality) && (d.generic_status.biosimilars_marketed ?? 0) >= 1,
  );
}

/** The generic-best regimen relies on a drug currently in shortage. */
export function genericBestHasShortage(tcr: TCR): boolean {
  return (
    !!tcr.generic_best &&
    tcr.generic_best.drugs.some((d) => d.generic_status.in_shortage === true)
  );
}

/** Efficacy retention for one stratum under the active toggles. null = no data. */
export function strataRetention(tcr: TCR, opts: CSystemOpts): number | null {
  // "Exclude shortaged": if the only generic option is in shortage, nothing
  // stockable remains → retention collapses to 0 for that stratum.
  if (opts.excludeShortaged && genericBestHasShortage(tcr)) return 0;
  // "Allow biosimilars": a frontier biologic with a marketed biosimilar can be
  // matched by that biosimilar → retention ≈ 1 for that stratum.
  if (opts.treatBiosimilarsAsGeneric && frontierHasMarketedBiosimilar(tcr)) return 1;
  const r = midpointR(tcr.gap?.efficacy_retention);
  if (r != null) return r;
  // No gap computed AND no generic regimen assemblable → generic-only retains
  // nothing (e.g. a frontier biologic with no biosimilar/generic substitute).
  if (tcr.generic_best == null) return 0;
  return null; // gap genuinely unknown for another reason → excluded from C_system
}

export function recomputeCSystem(
  tcrs: TCR[],
  nodesById: Map<string, DiseaseNode>,
  weights: Map<string, number>,
  opts: CSystemOpts,
): CSystemResult {
  // Average retention across a disease's strata.
  const byDisease = new Map<string, number[]>();
  for (const t of tcrs) {
    const r = strataRetention(t, opts);
    if (r == null) continue;
    const arr = byDisease.get(t.disease_id) ?? [];
    arr.push(r);
    byDisease.set(t.disease_id, arr);
  }

  // Renormalize weights over diseases that have both a burden weight and data.
  let totalW = 0;
  const diseaseR = new Map<string, number>();
  for (const [id, rs] of byDisease) {
    const w = weights.get(id) ?? 0;
    if (w <= 0) continue;
    diseaseR.set(id, rs.reduce((s, x) => s + x, 0) / rs.length);
    totalW += w;
  }

  const perSystemMap = new Map<string, number>();
  let value = 0;
  for (const [id, rStar] of diseaseR) {
    const w = (weights.get(id) ?? 0) / (totalW || 1);
    value += w * rStar;
    const system = nodesById.get(id)?.system ?? "Unknown";
    perSystemMap.set(system, (perSystemMap.get(system) ?? 0) + w * rStar);
  }

  const perSystem: SystemContribution[] = [...perSystemMap]
    .map(([system, contribution]) => ({ system, contribution }))
    .sort((a, b) => b.contribution - a.contribution);

  return { value, perSystem };
}
