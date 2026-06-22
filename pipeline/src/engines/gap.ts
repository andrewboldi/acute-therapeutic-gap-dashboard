// §6 — Efficacy retention R = E_gen / E_front, both vs a common comparator c_0
// on the same primary endpoint Y. Head-to-head → a point R (+ ratio CI when
// trial CIs are given). Network-meta / indirect → a RANGE, never a point
// (A6.2-A6.4), widened by evidence quality. gap_class is the ordinal binning.
import type { EvidenceQuality, GapClass, GapMetrics } from "@acute/shared";

export interface RInput {
  E_gen: number; // signed so larger = better, vs c_0
  E_front: number;
  evidence_quality: EvidenceQuality;
  endpoint: string;
  ci_gen?: [number, number];
  ci_front?: [number, number];
}

const round2 = (x: number) => Math.round(x * 100) / 100;

export function gapClass(R: number): GapClass {
  if (R >= 0.9) return "NEGLIGIBLE";
  if (R >= 0.7) return "MODERATE";
  if (R >= 0.4) return "SUBSTANTIAL";
  return "TRANSFORMATIVE";
}

/** Conservative ratio interval from the two trials' CIs (only if both given). */
function ratioCI(input: RInput): [number, number] | undefined {
  if (!input.ci_gen || !input.ci_front) return undefined;
  const [gl, gh] = input.ci_gen;
  const [fl, fh] = input.ci_front;
  if (fl <= 0 || fh <= 0) return undefined;
  return [round2(Math.max(0, gl / fh)), round2(gh / fl)];
}

const WIDEN: Record<EvidenceQuality, number> = {
  head_to_head: 0,
  network_meta: 0.1,
  indirect_cross_trial: 0.2,
};

export function computeR(input: RInput): GapMetrics {
  const { E_gen, E_front, evidence_quality, endpoint } = input;
  const point = E_front === 0 ? 0 : Math.max(0, E_gen / E_front);

  if (evidence_quality === "head_to_head") {
    return {
      endpoint_compared: endpoint,
      efficacy_retention: round2(point),
      evidence_quality,
      gap_class: gapClass(point),
      uncertainty: ratioCI(input),
    };
  }

  // Indirect comparisons are rendered as a range, never a single point.
  const w = WIDEN[evidence_quality];
  const lo = round2(Math.max(0, point - w));
  const hi = round2(point + w);
  return {
    endpoint_compared: endpoint,
    efficacy_retention: [lo, hi],
    evidence_quality,
    gap_class: gapClass(point), // class from the central estimate
    uncertainty: [lo, hi],
  };
}
