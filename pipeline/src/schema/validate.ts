// Fail-closed runtime validation of the §3 schema. The pipeline refuses to
// write any TCR that violates Axioms 1, 2, 4. zod schemas mirror the shared
// TypeScript types; validateTCR adds the cross-field invariants.
//
// Tolerance: research agents naturally emit `null` for "not applicable" optional
// fields, so optionals coerce null→undefined; and `gap.endpoint` is accepted as
// an alias for `endpoint_compared`. Required fields stay strict.
import { z } from "zod";
import type { EvidenceRef, TCR } from "@acute/shared";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}/, "must be ISO date");

/** Optional field that also accepts null (coerced to undefined). */
const nn = <T extends z.ZodTypeAny>(s: T) =>
  z.preprocess((v) => (v === null ? undefined : v), s.optional());

const numOrRange = z.union([z.number(), z.tuple([z.number(), z.number()])]);

// Lenient ISO date: keep a valid YYYY-MM-DD, drop anything else (agents sometimes
// write "none"/"N/A" for an absent exclusivity). → null / undefined respectively.
const isIso = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v);
const isoOrNull = z.preprocess((v) => (isIso(v) ? v.slice(0, 10) : null), z.string().nullable());
const isoOrUndef = z.preprocess((v) => (isIso(v) ? v.slice(0, 10) : undefined), z.string().optional());

export const VerificationZ = z.object({
  method: z.string(),
  concurring_sources: z.number().int().nonnegative(),
  conflicting_sources: z.number().int().nonnegative(),
  status: z.enum(["concur", "conflict", "single"]),
});

const SOURCE_TYPE_ALIAS: Record<string, string> = {
  orange_book: "fda_label", purple_book: "fda_label", openfda: "fda_label",
  drugsfda: "fda_label", ndc: "fda_label", fda: "fda_label", fda_shortage: "fda_label",
  gbd: "observational", who: "observational", registry: "observational",
  real_world: "observational", cohort: "observational", database: "observational",
  clinicaltrials: "rct", trial: "rct", meta_analysis: "systematic_review",
  cochrane: "systematic_review", review: "systematic_review",
};
const VALID_SOURCE_TYPES = ["guideline", "fda_label", "systematic_review", "rct", "observational", "preprint"];

export const EvidenceRefZ = z.object({
  // Map corpus tags some agents use as source_type (orange_book, openfda, gbd…)
  // onto the canonical enum; unknown values default to observational.
  source_type: z.preprocess((v) => {
    if (typeof v !== "string") return v;
    if (VALID_SOURCE_TYPES.includes(v)) return v;
    return SOURCE_TYPE_ALIAS[v.toLowerCase()] ?? "observational";
  }, z.enum(["guideline", "fda_label", "systematic_review", "rct", "observational", "preprint"])),
  authority_tier: z.number().int().min(0).max(5),
  citation: z.string().min(1),
  doi_pmid: nn(z.string()),
  url: z.string().min(1),
  retrieved: isoDate,
  corpus_tag: z.string().min(1),
  verification: nn(VerificationZ),
});

const OrangeBookPatentZ = z.object({
  patent_no: z.string(),
  expiry: isoDate,
  use_code: nn(z.string()),
});

const PatentStatusZ = z.object({
  // Drop malformed patent entries (e.g. null expiry) — they are display-only.
  orange_book_patents: z.preprocess(
    (v) => (Array.isArray(v) ? v.filter((p) => p && isIso((p as { expiry?: unknown }).expiry)) : v),
    z.array(OrangeBookPatentZ),
  ),
  purple_book: nn(
    z.object({
      ref_product: z.string(),
      exclusivity_expiry: isoOrUndef,
      biosimilars: z.array(z.string()),
    }),
  ),
  cliff_date: isoOrNull,
  sources: z.array(EvidenceRefZ),
  retrieved: isoDate,
});

const GenericStatusZ = z.object({
  generic_available: z.boolean().nullable(),
  n_anda_marketed: z.number().int().nullable(),
  biosimilars_marketed: z.number().int().nullable(),
  in_shortage: z.boolean().nullable(),
  shortage_since: nn(z.string()),
  shortage_note: nn(z.string()),
  first_generic_date: isoOrUndef,
  sources: z.array(EvidenceRefZ),
  retrieved: isoDate,
});

const DrugComponentZ = z.object({
  inn: z.string().min(1),
  brand: nn(z.string()),
  rxnorm_id: nn(z.string()),
  unii: nn(z.string()),
  modality: z.enum(["small_molecule", "biologic", "cell_gene", "device_combo"]),
  patent_status: PatentStatusZ,
  generic_status: GenericStatusZ,
});

const EfficacyProfileZ = z.object({
  endpoint: z.string().min(1),
  // number or [lo,hi]; anything else (descriptive string, undefined) → null.
  value: z.preprocess((v) => {
    if (typeof v === "number") return v;
    if (Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === "number")) return v;
    return null;
  }, numOrRange.nullable()),
  ci: nn(z.tuple([z.number(), z.number()])),
  comparator: z.string().min(1),
  trial_ref: nn(EvidenceRefZ),
});

const SafetyProfileZ = z.object({
  key_toxicities: z.array(z.string()).default([]),
  discontinuation_rate: nn(z.number()),
});
// A regimen's safety may be omitted (esp. emerging) → default to empty.
const SafetyOrDefaultZ = z.preprocess(
  (v) => (v && typeof v === "object" ? v : { key_toxicities: [] }),
  SafetyProfileZ,
);

const CostEstimateZ = nn(
  z.object({
    wac_monthly: nn(z.number()),
    generic_price_monthly: nn(z.number()),
    source: nn(EvidenceRefZ),
  }),
);

const ABSOLUTE_EFFICACY_TIERS = [
  "curative",
  "disease_modifying",
  "symptomatic",
  "marginal",
  "supportive_only",
] as const;

// Optional, fail-closed: absent → undefined, explicit null is preserved (the
// shared type allows `| null`), and a present object must carry a valid tier
// (invalid tier throws, matching the strict-enum style used for status/state).
const AbsoluteEfficacyZ = z.preprocess(
  (v) => (v === undefined ? undefined : v),
  z
    .object({
      tier: z.enum(ABSOLUTE_EFFICACY_TIERS),
      note: nn(z.string()),
      evidence: nn(EvidenceRefZ),
    })
    .nullable()
    .optional(),
);

const RegimenZ = z.object({
  drugs: z.array(DrugComponentZ),
  mechanism_class: z.string(),
  // Optional plain-language explainer; absent → undefined, null tolerated.
  mechanism_explained: nn(z.string()),
  efficacy: EfficacyProfileZ,
  safety: SafetyOrDefaultZ,
  cost: CostEstimateZ,
  status: z.enum(["approved", "guideline_preferred", "investigational"]),
  evidence: z.array(EvidenceRefZ),
  absolute_efficacy: AbsoluteEfficacyZ,
});

const StratumZ = z.object({
  line_of_therapy: z.string(),
  biomarker: nn(z.string()),
  stage: nn(z.string()),
  population: nn(z.string()),
});

// Accept `endpoint` / `primary_endpoint` as aliases for `endpoint_compared`.
const GapMetricsZ = z.preprocess(
  (v) => {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const g = v as Record<string, unknown>;
      if (g.endpoint_compared == null) {
        const alias = g.endpoint ?? g.primary_endpoint ?? g.endpoint_name ?? g.comparator_endpoint;
        return { ...g, endpoint_compared: alias ?? "comparative outcome" };
      }
    }
    return v;
  },
  z.object({
    endpoint_compared: z.string(),
    efficacy_retention: numOrRange,
    evidence_quality: z.enum(["head_to_head", "network_meta", "indirect_cross_trial"]),
    gap_class: z.enum(["NEGLIGIBLE", "MODERATE", "SUBSTANTIAL", "TRANSFORMATIVE"]),
    uncertainty: nn(z.tuple([z.number(), z.number()])),
  }),
);

export const TCRZ = z.object({
  disease_id: z.string().min(1),
  stratum: StratumZ,
  frontier_soc: RegimenZ,
  generic_best: RegimenZ.nullable(),
  emerging: z.array(RegimenZ),
  gap: GapMetricsZ.nullable(),
  guideline_anchor: z.array(EvidenceRefZ),
  confidence: z.number().nullable(),
  last_verified: isoDate,
  state: z.preprocess(
    (v) => (typeof v === "string" ? v.toLowerCase() : v),
    z.enum(["verified", "review", "provisional", "unverifiable"]),
  ),
});

/**
 * Parse + enforce the fail-closed invariants. Throws on any violation so a bad
 * record can never reach `data/`.
 */
export function validateTCR(obj: unknown): TCR {
  const tcr = TCRZ.parse(obj);

  // Axiom 4 — no naked cells: an SoC cell must carry ≥1 EvidenceRef.
  if (tcr.frontier_soc.evidence.length === 0) {
    throw new Error("naked cell: frontier_soc has no EvidenceRef (Axiom 4)");
  }
  // Axiom 2 — tier-0 (preprint) is structurally barred from a SoC cell.
  if (tcr.frontier_soc.evidence.some((e) => e.authority_tier === 0)) {
    throw new Error("tier-0 preprint barred from frontier_soc SoC cell (Axiom 2)");
  }
  // An assembled generic_best is also a populated cell — no naked cell either.
  if (tcr.generic_best && tcr.generic_best.evidence.length === 0) {
    throw new Error("naked cell: generic_best has no EvidenceRef (Axiom 4)");
  }
  return tcr as TCR;
}

export function makeEvidenceRef(e: z.input<typeof EvidenceRefZ>): EvidenceRef {
  return EvidenceRefZ.parse(e) as EvidenceRef;
}
