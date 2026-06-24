import type {
  AbsoluteEfficacyTier,
  CellState,
  Coverage,
  Dashboard,
  DiseaseNode,
  GapClass,
  Stratum,
  TCR,
} from "@acute/shared";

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

export interface FormularyStats {
  conditions: number;
  strata: number;
  /** Per-condition distribution of the WORST gap class across its strata. */
  byCondClass: Record<GapClass, number>;
  pctNegligible: number; // % of conditions whose worst gap is NEGLIGIBLE
  nTransformative: number; // conditions whose worst gap is TRANSFORMATIVE
  nSubstantialPlus: number; // conditions TRANSFORMATIVE or SUBSTANTIAL
  /** Worst-retention named conditions (TRANSFORMATIVE+SUBSTANTIAL), ascending R. */
  worst: { name: string; system: string; gapClass: GapClass; r: number | null }[];
  /** Organ systems where TRANSFORMATIVE+SUBSTANTIAL conditions cluster, by count. */
  systems: { system: string; count: number }[];
  noGenericStrata: number; // strata with generic_best == null
  /** frontier absolute-efficacy tier mix (per stratum), only populated tiers. */
  absMix: { tier: AbsoluteEfficacyTier; count: number }[];
  shortageGenerics: number; // distinct generics in FDA shortage across all regimens
}

/**
 * Plain-language stats for the Formulary Simulator, computed from live dashboard
 * data so the prose summary never drifts. `cSystemValue` is passed in (the view
 * already computes it via recomputeCSystem) to keep one source of truth.
 */
export function formularyStats(d: Dashboard): FormularyStats {
  const byId = nodesById(d);

  // Per-condition WORST gap class across its strata.
  const condSev = new Map<string, { sev: number; cls: GapClass }>();
  for (const t of d.tcrs) {
    const cls = displayGapClass(t);
    if (cls == null) continue;
    const sev = GAP_ORDER[cls];
    const prev = condSev.get(t.disease_id);
    if (!prev || sev < prev.sev) condSev.set(t.disease_id, { sev, cls });
  }
  const byCondClass: Record<GapClass, number> = {
    NEGLIGIBLE: 0,
    MODERATE: 0,
    SUBSTANTIAL: 0,
    TRANSFORMATIVE: 0,
  };
  for (const { cls } of condSev.values()) byCondClass[cls] += 1;
  const conditions = condSev.size;
  const pctNegligible = conditions ? (100 * byCondClass.NEGLIGIBLE) / conditions : 0;

  // Worst-retention named conditions (TRANSFORMATIVE + SUBSTANTIAL), dedup by
  // disease keeping the lowest retention, ascending.
  const worstByName = new Map<string, { name: string; system: string; gapClass: GapClass; r: number | null }>();
  for (const t of d.tcrs) {
    const cls = displayGapClass(t);
    if (cls !== "TRANSFORMATIVE" && cls !== "SUBSTANTIAL") continue;
    const node = byId.get(t.disease_id);
    const name = node?.name ?? t.disease_id;
    const dr = displayR(t);
    const r = dr == null ? null : Array.isArray(dr) ? (dr[0] + dr[1]) / 2 : dr;
    const prev = worstByName.get(name);
    if (!prev || (r ?? 1) < (prev.r ?? 1)) {
      worstByName.set(name, { name, system: node?.system ?? "Unknown", gapClass: cls, r });
    }
  }
  const worst = [...worstByName.values()].sort((a, b) => (a.r ?? 1) - (b.r ?? 1));

  // Organ-system clustering for those same conditions.
  const sysCount = new Map<string, number>();
  for (const { cls, system } of [...condSev].map(([id, v]) => ({ ...v, system: byId.get(id)?.system ?? "Unknown" }))) {
    if (cls === "TRANSFORMATIVE" || cls === "SUBSTANTIAL") sysCount.set(system, (sysCount.get(system) ?? 0) + 1);
  }
  const systems = [...sysCount].map(([system, count]) => ({ system, count })).sort((a, b) => b.count - a.count);

  const noGenericStrata = d.tcrs.filter((t) => t.generic_best == null).length;

  // Frontier absolute-efficacy tier mix (per stratum).
  const absCount = new Map<AbsoluteEfficacyTier, number>();
  for (const t of d.tcrs) {
    const tier = t.frontier_soc.absolute_efficacy?.tier;
    if (tier) absCount.set(tier, (absCount.get(tier) ?? 0) + 1);
  }
  const ABS_ORDER: AbsoluteEfficacyTier[] = ["curative", "disease_modifying", "symptomatic", "marginal", "supportive_only"];
  const absMix = ABS_ORDER.filter((t) => absCount.has(t)).map((tier) => ({ tier, count: absCount.get(tier) ?? 0 }));

  // Distinct generics flagged in live FDA shortage across all regimens.
  const shortInn = new Set<string>();
  for (const t of d.tcrs) {
    for (const reg of [t.frontier_soc, t.generic_best, ...t.emerging]) {
      if (!reg) continue;
      for (const drug of reg.drugs) {
        if (drug.generic_status.in_shortage === true) shortInn.add(drug.inn);
      }
    }
  }

  return {
    conditions,
    strata: d.tcrs.length,
    byCondClass,
    pctNegligible,
    nTransformative: byCondClass.TRANSFORMATIVE,
    nSubstantialPlus: byCondClass.TRANSFORMATIVE + byCondClass.SUBSTANTIAL,
    worst,
    systems,
    noGenericStrata,
    absMix,
    shortageGenerics: shortInn.size,
  };
}
