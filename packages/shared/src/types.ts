// §3 — Canonical data model (Therapeutic Comparison Record graph).
// Faithful to README §3, with two spec refinements:
//   - EvidenceRef.verification records Axiom-7 cross-checks mechanically.
//   - CellState is an explicit enum surfaced in the UI.
// Nullable fields encode the fail-closed states: a value is `null` only when the
// pipeline could not verify it (→ UNVERIFIABLE), never a guess.

export type CellState = "verified" | "review" | "provisional" | "unverifiable";

export type SourceType =
  | "guideline"
  | "fda_label"
  | "systematic_review"
  | "rct"
  | "observational"
  | "preprint";

/** 1 = guideline … 5 = observational; 0 = preprint (barred from SoC). */
export type AuthorityTier = 0 | 1 | 2 | 3 | 4 | 5;

export interface VerificationRecord {
  method: string; // e.g. "paperclip-repo-commit" | "orange-book-vs-openfda"
  concurring_sources: number;
  conflicting_sources: number;
  status: "concur" | "conflict" | "single";
}

export interface EvidenceRef {
  source_type: SourceType;
  authority_tier: AuthorityTier;
  citation: string;
  doi_pmid?: string;
  url: string;
  retrieved: string; // ISO date
  corpus_tag: string; // pubmed | pmc | biorxiv | medrxiv | cochrane | orange_book | purple_book | openfda | clinicaltrials | gbd
  verification?: VerificationRecord;
}

export type Modality = "small_molecule" | "biologic" | "cell_gene" | "device_combo";

export interface OrangeBookPatent {
  patent_no: string;
  expiry: string; // ISO date
  use_code?: string;
}

export interface PurpleBookEntry {
  ref_product: string;
  exclusivity_expiry?: string;
  biosimilars: string[];
}

export interface PatentStatus {
  orange_book_patents: OrangeBookPatent[];
  purple_book?: PurpleBookEntry;
  /** max expiry over ALL blocking IP (last blocker to fall); null = unverifiable. */
  cliff_date: string | null;
  sources: EvidenceRef[];
  retrieved: string;
}

export interface GenericStatus {
  generic_available: boolean | null; // null = unverifiable
  n_anda_marketed: number | null;
  biosimilars_marketed: number | null;
  in_shortage: boolean | null;
  shortage_since?: string | null; // ISO date the FDA first posted the shortage
  shortage_note?: string | null; // FDA-published availability/status note (openFDA)
  first_generic_date?: string;
  sources: EvidenceRef[];
  retrieved: string;
}

export interface DrugComponent {
  inn: string;
  brand?: string;
  rxnorm_id?: string;
  unii?: string;
  modality: Modality;
  patent_status: PatentStatus;
  generic_status: GenericStatus;
}

export interface EfficacyProfile {
  endpoint: string; // the named primary endpoint Y
  value: number | [number, number] | null; // point or range (null = unknown, e.g. emerging)
  ci?: [number, number];
  comparator: string; // common comparator c_0
  trial_ref?: EvidenceRef;
}

export interface SafetyProfile {
  key_toxicities: string[];
  discontinuation_rate?: number;
}

export interface CostEstimate {
  wac_monthly?: number;
  generic_price_monthly?: number;
  source?: EvidenceRef;
}

export type RegimenStatus = "approved" | "guideline_preferred" | "investigational";

/** Absolute efficacy tiers — "how good is this arm at all", independent of the relative gap metric R. */
export type AbsoluteEfficacyTier =
  | "curative"
  | "disease_modifying"
  | "symptomatic"
  | "marginal"
  | "supportive_only";

export interface Regimen {
  drugs: DrugComponent[];
  mechanism_class: string;
  mechanism_explained?: string; // plain-language: how this treatment addresses the disease
  efficacy: EfficacyProfile;
  safety: SafetyProfile;
  cost?: CostEstimate;
  status: RegimenStatus;
  evidence: EvidenceRef[]; // ≥1 required (enforced by validateTCR)
  /** Absolute quality of this arm's best achievable outcome (sourced; null when unclassified). Distinct from the relative gap metric R. */
  absolute_efficacy?: { tier: AbsoluteEfficacyTier; note?: string; evidence?: EvidenceRef } | null;
}

export type GapClass = "NEGLIGIBLE" | "MODERATE" | "SUBSTANTIAL" | "TRANSFORMATIVE";
export type EvidenceQuality = "head_to_head" | "network_meta" | "indirect_cross_trial";

export interface GapMetrics {
  endpoint_compared: string;
  efficacy_retention: number | [number, number]; // R, or a range when not head-to-head
  evidence_quality: EvidenceQuality;
  gap_class: GapClass;
  uncertainty?: [number, number]; // CI on R
}

export interface Stratum {
  line_of_therapy: string;
  biomarker?: string;
  stage?: string;
  population?: string;
}

/** A condition is in-scope iff ALL three hold (Decision D2). */
export interface InclusionCriteria {
  acute: boolean;
  drug_is_frontier: boolean;
  not_lifestyle_substitutable: boolean;
}

export interface Burden {
  dalys: number | null;
  prevalence?: number | null;
  incidence?: number | null;
  mortality?: number | null;
  evidence?: EvidenceRef;
  unverified?: boolean;
}

export interface DiseaseNode {
  id: string; // ICD-11 code + internal slug
  name: string;
  system: string; // organ system / GBD chapter
  type: "disease" | "symptom" | "syndrome";
  description?: string; // plain-language: how this disease works (pathophysiology)
  burden: Burden;
  inclusion: InclusionCriteria;
  strata: Stratum[];
  /** Frontier is primarily behavioral/lifestyle (e.g. early T2DM → diet/fasting);
   *  included for completeness but filterable so it doesn't crowd the drug-frontier view. */
  lifestyle_modifiable?: boolean;
  /** Acute (emergency/decompensation) vs chronic (ongoing management). */
  chronicity?: "acute" | "chronic";
}

export interface TherapeuticComparisonRecord {
  disease_id: string;
  stratum: Stratum;
  frontier_soc: Regimen;
  generic_best: Regimen | null; // null when no generic regimen is assemblable/verifiable
  emerging: Regimen[];
  gap: GapMetrics | null;
  guideline_anchor: EvidenceRef[]; // ≥1 Tier-1/2 expected
  confidence: number | null; // C_cell
  last_verified: string;
  state: CellState;
}

export type TCR = TherapeuticComparisonRecord;

/** Lifestyle-modifiable conditions excluded by design (Decision D2). */
export interface ExcludedCondition {
  id: string;
  name: string;
  reason: string;
}
