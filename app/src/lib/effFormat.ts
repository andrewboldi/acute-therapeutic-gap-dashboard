import type { EfficacyProfile, GapClass, TCR } from "@acute/shared";

/** Guess a short unit from the endpoint wording. */
function unitHint(endpoint: string): string {
  const e = endpoint.toLowerCase();
  if (/month|\(months\)|median (os|pfs|survival|dor)/.test(e)) return " mo";
  if (/\bhr\b|hazard ratio|1\s*[-−]\s*hr/.test(e)) return "";
  if (/%|percent|\brate\b|response|cure|remission|survival fraction|orr\b|\bcr\b|pasi|reduction|control/.test(e))
    return "%";
  return "";
}

const num = (n: number) => (Number.isInteger(n) ? `${n}` : n.toFixed(2).replace(/\.?0+$/, ""));

/** Format a bare number for display (drops trailing zeros). */
export const fmtNum = (n: number): string => num(n);

/** Short effectiveness string, e.g. "72 mo", "88%", "0.20", "47–55%", "—". */
export function effShort(eff?: EfficacyProfile | null): string {
  if (!eff || eff.value == null) return "—";
  const u = unitHint(eff.endpoint);
  const v = eff.value;
  return Array.isArray(v) ? `${num(v[0])}–${num(v[1])}${u}` : `${num(v)}${u}`;
}

const mid = (v: number | [number, number]) => (Array.isArray(v) ? (v[0] + v[1]) / 2 : v);

export interface EffDiff {
  /** Absolute frontier − generic on the shared endpoint, if both numeric. */
  absolute: number | null;
  unit: string;
  /** Retention R = generic / frontier (0–1+), from the gap metric. */
  retention: number | null;
}

export function effDiff(tcr: TCR): EffDiff {
  const f = tcr.frontier_soc.efficacy;
  const g = tcr.generic_best?.efficacy;
  const unit = unitHint(f?.endpoint ?? "");
  let absolute: number | null = null;
  if (f?.value != null && g?.value != null) absolute = mid(f.value) - mid(g.value);
  const r = tcr.gap?.efficacy_retention;
  const retention = r == null ? (tcr.generic_best == null ? 0 : null) : mid(r);
  return { absolute, unit, retention };
}

export const fmtSigned = (n: number, unit: string) => `${n > 0 ? "+" : ""}${num(n)}${unit}`;

/** Trim an endpoint phrase to a short noun for inline prose, e.g.
 *  "median overall survival (months)" → "median overall survival". */
export function shortEndpoint(endpoint: string): string {
  let s = endpoint
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\bvs\.?\b.*$/i, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  // Some records pack a whole sentence into the endpoint — keep just the first clause.
  s = s.split(/[.;,]\s/)[0]!.trim();
  if (s.length > 64) s = `${s.slice(0, 61).trimEnd()}…`;
  return s;
}

export interface ComparisonSummary {
  /** Retention R = generic / frontier (0–1+), or null if unquantified. */
  retention: number | null;
  retentionPct: number | null;
  gapClass: GapClass | null;
  /** Absolute benefit given up going generic (≥0), in `unit`; null if not both numeric. */
  absLoss: number | null;
  unit: string;
  endpoint: string;
  frontierVal: string;
  genericVal: string;
  /** No generic-only regimen can be assembled for this stratum. */
  noGeneric: boolean;
}

/** One structured object that drives both the verdict sentence and the kept/lost bar. */
export function comparisonSummary(tcr: TCR): ComparisonSummary {
  const f = tcr.frontier_soc.efficacy;
  const g = tcr.generic_best?.efficacy ?? null;
  const { absolute, unit, retention } = effDiff(tcr);
  const gapClass: GapClass | null =
    tcr.gap?.gap_class ?? (tcr.generic_best == null ? "TRANSFORMATIVE" : null);
  return {
    retention,
    retentionPct: retention == null ? null : Math.round(retention * 100),
    gapClass,
    absLoss: absolute == null ? null : Math.abs(absolute),
    unit,
    endpoint: tcr.gap?.endpoint_compared || f.endpoint,
    frontierVal: effShort(f),
    genericVal: g ? effShort(g) : "—",
    noGeneric: tcr.generic_best == null,
  };
}
