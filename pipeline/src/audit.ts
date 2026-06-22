// §13 — Definition-of-Done audit. Asserts the proof obligations P2–P7 over the
// built TCRs (P1 coverage + P6 UI are checked elsewhere). Run after finalize.
import type { TCR } from "@acute/shared";

export interface DoDReport {
  p2_no_tier0_soc: boolean;
  p3_generic_provenance: boolean;
  p4_gap_and_confidence: boolean;
  p5_unverifiable_flagged: boolean;
  p7_no_naked_cells: boolean;
  violations: string[];
  passed: boolean;
}

export function auditDoD(tcrs: TCR[]): DoDReport {
  const v: string[] = [];

  for (const t of tcrs) {
    const socCells = [t.frontier_soc, ...(t.generic_best ? [t.generic_best] : [])];

    // P2 — no preprint (tier-0) in any standard-of-care cell.
    for (const reg of socCells) {
      if (reg.evidence.some((e) => e.authority_tier === 0)) {
        v.push(`P2 ${t.disease_id}: tier-0 evidence in a SoC cell`);
      }
    }

    // P7 — no naked cells.
    if (t.frontier_soc.evidence.length === 0) v.push(`P7 ${t.disease_id}: frontier_soc naked`);
    if (t.generic_best && t.generic_best.evidence.length === 0) {
      v.push(`P7 ${t.disease_id}: generic_best naked`);
    }
    for (const e of t.emerging) {
      if (e.evidence.length === 0) v.push(`P7 ${t.disease_id}: an emerging regimen is naked`);
    }

    // P3 — every generic-available DRUG has structured-source provenance (a
    // marketed count or a cited source). Procedures/devices have no ANDA and are
    // exempt from the count requirement.
    if (t.generic_best) {
      for (const d of t.generic_best.drugs) {
        if (d.modality === "device_combo") continue;
        const g = d.generic_status;
        const hasProvenance =
          g.n_anda_marketed != null || g.biosimilars_marketed != null || g.sources.length > 0;
        if (g.generic_available === true && !hasProvenance) {
          v.push(`P3 ${t.disease_id}/${d.inn}: generic-available without count or cited source`);
        }
      }
    }

    // P4 — every TCR has a confidence; a populated generic_best implies a gap.
    if (t.confidence == null) v.push(`P4 ${t.disease_id}: null confidence`);
    if (t.generic_best && t.gap == null) v.push(`P4 ${t.disease_id}: generic_best present but no gap`);

    // P5 — a record with an unverifiable generic component cannot be "verified".
    const hasNullAvail =
      !!t.generic_best && t.generic_best.drugs.some((d) => d.generic_status.generic_available === null);
    if (hasNullAvail && t.state === "verified") {
      v.push(`P5 ${t.disease_id}: verified state with an unverifiable generic component`);
    }
  }

  const has = (p: string) => v.some((x) => x.startsWith(p));
  return {
    p2_no_tier0_soc: !has("P2"),
    p3_generic_provenance: !has("P3"),
    p4_gap_and_confidence: !has("P4"),
    p5_unverifiable_flagged: !has("P5"),
    p7_no_naked_cells: !has("P7"),
    violations: v,
    passed: v.length === 0,
  };
}
