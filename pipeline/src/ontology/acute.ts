// Acute ontology (Decision D2). A condition is in-scope iff it is acute, its
// frontier is a drug/procedure, and it is NOT lifestyle-substitutable at the
// moment of presentation. Chronic lifestyle-modifiable conditions are excluded
// by design — there the frontier is not a molecule. An *acute decompensation*
// of such a disease (e.g. DKA needs insulin now) is back in scope.
//
// Burden.dalys starts null (unverified). The research pipeline attaches real,
// cited figures; nothing here is fabricated.
import type { DiseaseNode, ExcludedCondition, InclusionCriteria, Stratum } from "@acute/shared";

const IN: InclusionCriteria = {
  acute: true,
  drug_is_frontier: true,
  not_lifestyle_substitutable: true,
};

function node(
  id: string,
  name: string,
  system: string,
  type: DiseaseNode["type"],
  strata: Stratum[],
): DiseaseNode {
  return {
    id,
    name,
    system,
    type,
    burden: { dalys: null, unverified: true },
    inclusion: IN,
    strata,
  };
}

export const ACUTE_NODES: DiseaseNode[] = [
  node("anaphylaxis", "Anaphylaxis", "Immune / Allergic", "disease", [
    { line_of_therapy: "1L", population: "adult" },
  ]),
  node("opioid-overdose", "Opioid overdose", "Toxicology", "disease", [
    { line_of_therapy: "1L", population: "adult" },
  ]),
  node("acute-ischemic-stroke", "Acute ischemic stroke", "Cerebrovascular", "disease", [
    { line_of_therapy: "1L", stage: "≤4.5h, LVO-eligible", population: "adult" },
  ]),
  node("stemi", "ST-elevation myocardial infarction", "Cardiovascular", "disease", [
    { line_of_therapy: "1L", stage: "primary PCI pathway", population: "adult" },
  ]),
  node("sepsis-septic-shock", "Sepsis / septic shock", "Infectious", "syndrome", [
    { line_of_therapy: "1L", biomarker: "non-MDR pathogen", population: "adult" },
    { line_of_therapy: "1L", biomarker: "MDR / resistant pathogen", population: "adult" },
  ]),
  node("status-epilepticus", "Status epilepticus", "Neurological", "syndrome", [
    { line_of_therapy: "2L (established, post-benzodiazepine)", population: "adult" },
  ]),
  node("bacterial-meningitis", "Acute bacterial meningitis", "Infectious", "disease", [
    { line_of_therapy: "1L empiric", population: "adult" },
  ]),
  node(
    "anticoagulant-major-bleed",
    "Anticoagulant-related major bleed (reversal)",
    "Hematology",
    "syndrome",
    [
      { line_of_therapy: "1L reversal", biomarker: "factor Xa inhibitor-associated", population: "adult" },
      { line_of_therapy: "1L reversal", biomarker: "dabigatran-associated", population: "adult" },
    ],
  ),
  node("tumor-lysis-syndrome", "Tumor lysis syndrome", "Oncologic emergency", "syndrome", [
    { line_of_therapy: "1L", stage: "high-risk / established", population: "adult" },
  ]),
  node("febrile-neutropenia", "Febrile neutropenia", "Oncologic emergency", "syndrome", [
    { line_of_therapy: "1L empiric", population: "high-risk adult" },
  ]),
  node(
    "chemo-induced-nv",
    "Chemotherapy-induced nausea & vomiting (acute)",
    "Palliative / Supportive",
    "symptom",
    [{ line_of_therapy: "1L prophylaxis", stage: "highly emetogenic", population: "adult" }],
  ),
  node("postpartum-hemorrhage", "Postpartum hemorrhage", "Obstetric", "disease", [
    { line_of_therapy: "1L", population: "adult" },
  ]),
  node("hypertensive-emergency", "Hypertensive emergency", "Cardiovascular", "disease", [
    { line_of_therapy: "1L IV", population: "adult" },
  ]),
  node("acute-severe-pain", "Acute severe pain (cancer crisis)", "Palliative", "symptom", [
    { line_of_therapy: "1L", population: "adult, opioid-naive/tolerant" },
  ]),
  node(
    "acute-pulmonary-embolism",
    "Acute pulmonary embolism (high-risk)",
    "Cardiopulmonary",
    "disease",
    [{ line_of_therapy: "1L", stage: "high-risk / massive", population: "adult" }],
  ),
  node("acute-agitation", "Acute agitation (behavioral emergency)", "Psychiatric", "symptom", [
    { line_of_therapy: "1L", population: "adult" },
  ]),
];

/**
 * Lifestyle-modifiable conditions excluded by design. Listed so the dashboard
 * can state its own boundary rather than silently omitting them.
 */
export const EXCLUDED: ExcludedCondition[] = [
  {
    id: "early-type-2-diabetes",
    name: "Early / pre- type 2 diabetes",
    reason:
      "Frontier is behavioral (dietary change, time-restricted eating/fasting, weight loss), not a molecule. A drug is not the preferred first intervention at presentation.",
  },
  {
    id: "uncomplicated-hypertension",
    name: "Uncomplicated essential hypertension",
    reason: "First-line frontier is lifestyle (sodium, weight, exercise); not an acute drug emergency.",
  },
  {
    id: "hyperlipidemia",
    name: "Primary hyperlipidemia",
    reason: "Lifestyle-modifiable; chronic, not acute. Out of scope by design.",
  },
  {
    id: "metabolic-syndrome",
    name: "Metabolic syndrome",
    reason: "Behaviorally driven and chronic; the frontier is lifestyle, not pharmacotherapy.",
  },
];

/** Throws if any inclusion criterion is false. */
export function assertInScope(n: DiseaseNode): void {
  const { acute, drug_is_frontier, not_lifestyle_substitutable } = n.inclusion;
  if (!acute) throw new Error(`${n.id}: not acute — out of scope (D2)`);
  if (!drug_is_frontier) throw new Error(`${n.id}: frontier is not a drug — out of scope (D2)`);
  if (!not_lifestyle_substitutable)
    throw new Error(`${n.id}: lifestyle-substitutable — out of scope (D2)`);
}
