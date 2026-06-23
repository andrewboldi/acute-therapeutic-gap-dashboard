import type { CellState, Coverage, Dashboard, DiseaseNode, GapClass, Stratum, TCR } from "@acute/shared";

/** Hide lifestyle-modifiable conditions unless `show` (recomputes coverage). */
export function filterLifestyle(d: Dashboard, show: boolean): Dashboard {
  if (show) return d;
  const lifestyleIds = new Set(d.ontology.filter((n) => n.lifestyle_modifiable).map((n) => n.id));
  if (lifestyleIds.size === 0) return d;
  const ontology = d.ontology.filter((n) => !lifestyleIds.has(n.id));
  const tcrs = d.tcrs.filter((t) => !lifestyleIds.has(t.disease_id));
  const builtIds = new Set(tcrs.map((t) => t.disease_id));
  const byState: Record<CellState, number> = { verified: 0, review: 0, provisional: 0, unverifiable: 0 };
  for (const t of tcrs) byState[t.state] += 1;
  const coverage: Coverage = {
    total_nodes: ontology.length,
    built_nodes: builtIds.size,
    total_tcrs: tcrs.length,
    byState,
    unbuilt: ontology.filter((n) => !builtIds.has(n.id)).map((n) => ({ id: n.id, name: n.name })),
  };
  return { ...d, ontology, tcrs, coverage };
}

export function lifestyleCount(d: Dashboard): number {
  return new Set(d.ontology.filter((n) => n.lifestyle_modifiable).map((n) => n.id)).size;
}

export interface GridRow {
  key: string;
  tcr: TCR;
  node: DiseaseNode | undefined;
  diseaseName: string;
  system: string;
  stratumLabel: string;
}

export function stratumLabel(s: Stratum): string {
  return [s.line_of_therapy, s.biomarker, s.stage, s.population].filter(Boolean).join(" · ");
}

export function nodesById(d: Dashboard): Map<string, DiseaseNode> {
  return new Map(d.ontology.map((n) => [n.id, n]));
}

export function weightsMap(d: Dashboard): Map<string, number> {
  return new Map(Object.entries(d.weights));
}

export function buildRows(d: Dashboard): GridRow[] {
  const byId = nodesById(d);
  return d.tcrs.map((tcr, i) => {
    const node = byId.get(tcr.disease_id);
    return {
      key: `${tcr.disease_id}-${i}`,
      tcr,
      node,
      diseaseName: node?.name ?? tcr.disease_id,
      system: node?.system ?? "Unknown",
      stratumLabel: stratumLabel(tcr.stratum),
    };
  });
}

export interface UnbuiltRow {
  id: string;
  name: string;
  system: string;
}

export function unbuiltRows(d: Dashboard): UnbuiltRow[] {
  const builtIds = new Set(d.tcrs.map((t) => t.disease_id));
  return d.ontology
    .filter((n) => !builtIds.has(n.id))
    .map((n) => ({ id: n.id, name: n.name, system: n.system }));
}

export function groupBySystem(rows: GridRow[]): [string, GridRow[]][] {
  const m = new Map<string, GridRow[]>();
  for (const r of rows) {
    const arr = m.get(r.system) ?? [];
    arr.push(r);
    m.set(r.system, arr);
  }
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

const GAP_ORDER: Record<GapClass, number> = {
  TRANSFORMATIVE: 0,
  SUBSTANTIAL: 1,
  MODERATE: 2,
  NEGLIGIBLE: 3,
};

export function gapSeverity(tcr: TCR): number {
  return tcr.gap ? GAP_ORDER[tcr.gap.gap_class] : 4;
}

export function rValue(tcr: TCR): number | null {
  const r = tcr.gap?.efficacy_retention;
  if (r == null) return null;
  return Array.isArray(r) ? (r[0] + r[1]) / 2 : r;
}

/** R for display: a stratum with no assemblable generic regimen retains 0. */
export function displayR(tcr: TCR): number | [number, number] | null {
  if (tcr.gap) return tcr.gap.efficacy_retention;
  if (tcr.generic_best == null) return 0;
  return null;
}

export function displayGapClass(tcr: TCR): GapClass | null {
  if (tcr.gap) return tcr.gap.gap_class;
  if (tcr.generic_best == null) return "TRANSFORMATIVE";
  return null;
}

export const SYSTEMS = (d: Dashboard): string[] =>
  [...new Set(d.ontology.map((n) => n.system))].sort();
