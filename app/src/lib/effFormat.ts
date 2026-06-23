import type { EfficacyProfile, TCR } from "@acute/shared";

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
