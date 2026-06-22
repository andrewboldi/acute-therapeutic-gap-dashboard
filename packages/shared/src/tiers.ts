// §5.2 — Source-authority hierarchy. Tier weight T feeds C_cell (§9).
import type { AuthorityTier, SourceType } from "./types";

export const TIER_WEIGHTS: Record<AuthorityTier, number> = {
  0: 0, // preprint / phase 1-2 / abstract — excluded for SoC
  1: 1.0, // current practice guidelines (NCCN, ASCO, AHA/ASA, …)
  2: 0.9, // FDA-approved labeling / DailyMed
  3: 0.75, // landmark phase-3 RCT
  4: 0.6, // systematic review / meta-analysis
  5: 0.4, // observational / real-world evidence
};

const SOURCE_TO_TIER: Record<SourceType, AuthorityTier> = {
  guideline: 1,
  fda_label: 2,
  rct: 3,
  systematic_review: 4,
  observational: 5,
  preprint: 0,
};

export function classifySource(sourceType: SourceType): {
  tier: AuthorityTier;
  weight: number;
} {
  const tier = SOURCE_TO_TIER[sourceType];
  return { tier, weight: TIER_WEIGHTS[tier] };
}

export type SoCEligibility = "ok" | "provisional" | "barred";

/**
 * A frontier_soc cell needs a Tier-1/2 source ("ok"). Tier 3-5 alone →
 * PROVISIONAL. Tier 0 (preprint) is structurally barred (Axiom 2).
 */
export function socEligibility(tier: AuthorityTier): SoCEligibility {
  if (tier === 1 || tier === 2) return "ok";
  if (tier >= 3 && tier <= 5) return "provisional";
  return "barred";
}
