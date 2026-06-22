// §5 / Axiom 2 — derive a frontier_soc cell's state from its evidence tiers.
// A SoC cell needs a Tier-1/2 source to be "verified"; Tier 3-5 alone →
// "provisional"; any Tier-0 (preprint) is a hard error (defense in depth — the
// schema validator also bars it).
import type { AuthorityTier, EvidenceRef } from "@acute/shared";
import { socEligibility } from "@acute/shared";

/** Highest-authority tier among evidence (1 is best). null if none tiered. */
export function bestTier(evidence: EvidenceRef[]): AuthorityTier | null {
  const tiers = evidence.map((e) => e.authority_tier).filter((t) => t > 0);
  return tiers.length === 0 ? null : (Math.min(...tiers) as AuthorityTier);
}

export interface SoCState {
  state: "verified" | "provisional";
  best_tier: AuthorityTier | null;
}

export function socState(evidence: EvidenceRef[]): SoCState {
  if (evidence.some((e) => e.authority_tier === 0)) {
    throw new Error("tier-0 (preprint) cannot back a frontier_soc cell (Axiom 2)");
  }
  const bt = bestTier(evidence);
  if (bt === null) return { state: "provisional", best_tier: null };
  return { state: socEligibility(bt) === "ok" ? "verified" : "provisional", best_tier: bt };
}
