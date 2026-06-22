// §9 — Per-cell confidence C_cell = T · A · R_ec.
//   T    authority-tier weight of the highest-tier backing source (§5.2)
//   A    agreement factor = n_concur / n_sources
//   R_ec recency factor = e^(-λτ), τ = source age in years
import type { GapClass } from "@acute/shared";

/** Domain decay constants λ (fast-moving fields decay faster). */
export const DECAY = {
  oncology: 0.35,
  antimicrobial: 0.3,
  stable_emergency: 0.1,
} as const;
export type DecayDomain = keyof typeof DECAY;

export interface ConfidenceInput {
  tier_weight: number; // T ∈ [0,1]
  n_concur: number;
  n_sources: number;
  source_age_years: number; // τ
  lambda: number; // λ
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export function cConfidence(i: ConfidenceInput): number {
  const A = i.n_sources > 0 ? i.n_concur / i.n_sources : 0;
  const Rec = Math.exp(-i.lambda * Math.max(0, i.source_age_years));
  return clamp01(i.tier_weight * A * Rec);
}

/** Convenience: pick λ for a disease system (oncology/antimicrobial decay fast). */
export function decayFor(system: string): number {
  const s = system.toLowerCase();
  if (s.includes("oncolog")) return DECAY.oncology;
  if (s.includes("infect")) return DECAY.antimicrobial;
  return DECAY.stable_emergency;
}

/** Gap classes that should always surface regardless of confidence (UI hint). */
export const HIGH_SALIENCE: GapClass[] = ["SUBSTANTIAL", "TRANSFORMATIVE"];
