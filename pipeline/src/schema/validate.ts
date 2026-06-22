// Fail-closed runtime validation of the §3 schema. The pipeline refuses to
// write any TCR that violates Axioms 1, 2, 4. zod schemas mirror the shared
// TypeScript types; validateTCR adds the cross-field invariants.
import { z } from "zod";
import type { EvidenceRef, TCR } from "@acute/shared";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}/, "must be ISO date");

export const VerificationZ = z.object({
  method: z.string(),
  concurring_sources: z.number().int().nonnegative(),
  conflicting_sources: z.number().int().nonnegative(),
  status: z.enum(["concur", "conflict", "single"]),
});

export const EvidenceRefZ = z.object({
  source_type: z.enum([
    "guideline",
    "fda_label",
    "systematic_review",
    "rct",
    "observational",
    "preprint",
  ]),
  authority_tier: z.number().int().min(0).max(5),
  citation: z.string().min(1),
  doi_pmid: z.string().optional(),
  url: z.string().min(1),
  retrieved: isoDate,
  corpus_tag: z.string().min(1),
  verification: VerificationZ.optional(),
});

const OrangeBookPatentZ = z.object({
  patent_no: z.string(),
  expiry: isoDate,
  use_code: z.string().optional(),
});

const PatentStatusZ = z.object({
  orange_book_patents: z.array(OrangeBookPatentZ),
  purple_book: z
    .object({
      ref_product: z.string(),
      exclusivity_expiry: isoDate.optional(),
      biosimilars: z.array(z.string()),
    })
    .optional(),
  cliff_date: isoDate.nullable(),
  sources: z.array(EvidenceRefZ),
  retrieved: isoDate,
});

const GenericStatusZ = z.object({
  generic_available: z.boolean().nullable(),
  n_anda_marketed: z.number().int().nullable(),
  biosimilars_marketed: z.number().int().nullable(),
  in_shortage: z.boolean().nullable(),
  first_generic_date: z.string().optional(),
  sources: z.array(EvidenceRefZ),
  retrieved: isoDate,
});

const DrugComponentZ = z.object({
  inn: z.string().min(1),
  brand: z.string().optional(),
  rxnorm_id: z.string().optional(),
  unii: z.string().optional(),
  modality: z.enum(["small_molecule", "biologic", "cell_gene", "device_combo"]),
  patent_status: PatentStatusZ,
  generic_status: GenericStatusZ,
});

const numOrRange = z.union([z.number(), z.tuple([z.number(), z.number()])]);

const EfficacyProfileZ = z.object({
  endpoint: z.string().min(1),
  value: numOrRange,
  ci: z.tuple([z.number(), z.number()]).optional(),
  comparator: z.string().min(1),
  trial_ref: EvidenceRefZ.optional(),
});

const SafetyProfileZ = z.object({
  key_toxicities: z.array(z.string()),
  discontinuation_rate: z.number().optional(),
});

const CostEstimateZ = z
  .object({
    wac_monthly: z.number().optional(),
    generic_price_monthly: z.number().optional(),
    source: EvidenceRefZ.optional(),
  })
  .optional();

const RegimenZ = z.object({
  drugs: z.array(DrugComponentZ),
  mechanism_class: z.string(),
  efficacy: EfficacyProfileZ,
  safety: SafetyProfileZ,
  cost: CostEstimateZ,
  status: z.enum(["approved", "guideline_preferred", "investigational"]),
  evidence: z.array(EvidenceRefZ),
});

const StratumZ = z.object({
  line_of_therapy: z.string(),
  biomarker: z.string().optional(),
  stage: z.string().optional(),
  population: z.string().optional(),
});

const GapMetricsZ = z.object({
  endpoint_compared: z.string(),
  efficacy_retention: numOrRange,
  evidence_quality: z.enum(["head_to_head", "network_meta", "indirect_cross_trial"]),
  gap_class: z.enum(["NEGLIGIBLE", "MODERATE", "SUBSTANTIAL", "TRANSFORMATIVE"]),
  uncertainty: z.tuple([z.number(), z.number()]).optional(),
});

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
  state: z.enum(["verified", "review", "provisional", "unverifiable"]),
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
