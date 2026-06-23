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

  // ── Expansion toward broad coverage of common acute hospital presentations ──
  // Cardiovascular
  node("acute-decompensated-heart-failure", "Acute decompensated heart failure", "Cardiovascular", "syndrome", [
    { line_of_therapy: "1L", stage: "acute pulmonary edema / congestion", population: "adult" },
  ]),
  node("atrial-fibrillation-rvr", "Atrial fibrillation with rapid ventricular response", "Cardiovascular", "disease", [
    { line_of_therapy: "1L", stage: "rate control, hemodynamically stable", population: "adult" },
  ]),
  node("supraventricular-tachycardia", "Supraventricular tachycardia", "Cardiovascular", "disease", [
    { line_of_therapy: "1L", stage: "stable, regular narrow-complex", population: "adult" },
  ]),
  node("cardiac-arrest", "Cardiac arrest (ACLS)", "Cardiovascular", "syndrome", [
    { line_of_therapy: "1L", stage: "shockable (VF/pulseless VT)", population: "adult" },
    { line_of_therapy: "1L", stage: "non-shockable (PEA/asystole)", population: "adult" },
  ]),
  node("symptomatic-bradycardia", "Symptomatic bradycardia", "Cardiovascular", "disease", [
    { line_of_therapy: "1L", stage: "unstable", population: "adult" },
  ]),
  node("cardiogenic-shock", "Cardiogenic shock", "Cardiovascular", "syndrome", [
    { line_of_therapy: "1L", stage: "SCAI C-D", population: "adult" },
  ]),
  node("aortic-dissection", "Acute aortic dissection", "Cardiovascular", "disease", [
    { line_of_therapy: "1L", stage: "impulse control (HR/BP)", population: "adult" },
  ]),
  node("nstemi-unstable-angina", "NSTEMI / unstable angina", "Cardiovascular", "disease", [
    { line_of_therapy: "1L", population: "adult" },
  ]),
  // Respiratory
  node("asthma-exacerbation", "Acute severe asthma exacerbation", "Respiratory", "disease", [
    { line_of_therapy: "1L", stage: "severe / status asthmaticus", population: "adult" },
  ]),
  node("copd-exacerbation", "COPD exacerbation", "Respiratory", "disease", [
    { line_of_therapy: "1L", stage: "severe", population: "adult" },
  ]),
  node("severe-cap", "Severe community-acquired pneumonia", "Infectious", "disease", [
    { line_of_therapy: "1L empiric", stage: "ICU", population: "adult" },
  ]),
  // Neurological
  node("intracerebral-hemorrhage", "Acute intracerebral hemorrhage", "Cerebrovascular", "disease", [
    { line_of_therapy: "1L", stage: "BP control + anticoagulation reversal", population: "adult" },
  ]),
  node("subarachnoid-hemorrhage", "Aneurysmal subarachnoid hemorrhage", "Cerebrovascular", "disease", [
    { line_of_therapy: "1L", stage: "vasospasm prophylaxis + securing", population: "adult" },
  ]),
  node("status-migrainosus", "Status migrainosus", "Neurological", "symptom", [
    { line_of_therapy: "1L ED", population: "adult" },
  ]),
  node("alcohol-withdrawal", "Severe alcohol withdrawal / delirium tremens", "Toxicology", "syndrome", [
    { line_of_therapy: "1L", stage: "severe / DTs", population: "adult" },
  ]),
  node("myasthenic-crisis", "Myasthenic crisis", "Neurological", "syndrome", [
    { line_of_therapy: "1L", stage: "respiratory failure", population: "adult" },
  ]),
  node("guillain-barre", "Guillain-Barré syndrome (acute)", "Neurological", "disease", [
    { line_of_therapy: "1L", population: "adult" },
  ]),
  // GI / Hepatic
  node("upper-gi-bleed", "Acute upper GI bleed", "Gastrointestinal", "syndrome", [
    { line_of_therapy: "1L", biomarker: "non-variceal (peptic ulcer)", population: "adult" },
    { line_of_therapy: "1L", biomarker: "variceal", population: "adult" },
  ]),
  node("acute-pancreatitis", "Acute pancreatitis", "Gastrointestinal", "disease", [
    { line_of_therapy: "1L", stage: "severe", population: "adult" },
  ]),
  node("acute-cholangitis", "Acute cholangitis", "Gastrointestinal", "disease", [
    { line_of_therapy: "1L empiric", population: "adult" },
  ]),
  node("hepatic-encephalopathy", "Acute hepatic encephalopathy", "Gastrointestinal", "syndrome", [
    { line_of_therapy: "1L", population: "adult" },
  ]),
  node("c-difficile-colitis", "C. difficile colitis (severe/fulminant)", "Infectious", "disease", [
    { line_of_therapy: "1L", stage: "severe / fulminant", population: "adult" },
  ]),
  node("acute-liver-failure", "Acute liver failure", "Gastrointestinal", "syndrome", [
    { line_of_therapy: "1L", biomarker: "acetaminophen-induced", population: "adult" },
  ]),
  // Endocrine / Metabolic
  node("diabetic-ketoacidosis", "Diabetic ketoacidosis", "Endocrine / Metabolic", "syndrome", [
    { line_of_therapy: "1L", population: "adult" },
  ]),
  node("hyperosmolar-hyperglycemic-state", "Hyperosmolar hyperglycemic state", "Endocrine / Metabolic", "syndrome", [
    { line_of_therapy: "1L", population: "adult" },
  ]),
  node("hyperkalemia", "Severe hyperkalemia", "Endocrine / Metabolic", "syndrome", [
    { line_of_therapy: "1L", stage: "with ECG changes", population: "adult" },
  ]),
  node("severe-hyponatremia", "Severe symptomatic hyponatremia", "Endocrine / Metabolic", "syndrome", [
    { line_of_therapy: "1L", stage: "symptomatic", population: "adult" },
  ]),
  node("severe-hypoglycemia", "Severe hypoglycemia", "Endocrine / Metabolic", "syndrome", [
    { line_of_therapy: "1L", population: "adult" },
  ]),
  node("thyroid-storm", "Thyroid storm", "Endocrine / Metabolic", "syndrome", [
    { line_of_therapy: "1L", population: "adult" },
  ]),
  node("adrenal-crisis", "Acute adrenal crisis", "Endocrine / Metabolic", "syndrome", [
    { line_of_therapy: "1L", population: "adult" },
  ]),
  // Hematology / Oncology emergencies
  node("sickle-cell-crisis", "Sickle cell acute crisis", "Hematology", "syndrome", [
    { line_of_therapy: "1L", biomarker: "vaso-occlusive pain crisis", population: "adult" },
    { line_of_therapy: "1L", biomarker: "acute chest syndrome", population: "adult" },
  ]),
  node("hypercalcemia-of-malignancy", "Hypercalcemia of malignancy", "Oncologic emergency", "syndrome", [
    { line_of_therapy: "1L", population: "adult" },
  ]),
  node("ttp", "Thrombotic thrombocytopenic purpura (acute)", "Hematology", "disease", [
    { line_of_therapy: "1L", population: "adult" },
  ]),
  node("malignant-cord-compression", "Malignant spinal cord compression", "Oncologic emergency", "syndrome", [
    { line_of_therapy: "1L", population: "adult" },
  ]),
  // Infectious
  node("pyelonephritis-urosepsis", "Acute pyelonephritis / urosepsis", "Infectious", "disease", [
    { line_of_therapy: "1L empiric", population: "adult" },
  ]),
  node("necrotizing-fasciitis", "Necrotizing soft-tissue infection", "Infectious", "disease", [
    { line_of_therapy: "1L empiric", population: "adult" },
  ]),
  node("infective-endocarditis", "Acute infective endocarditis", "Infectious", "disease", [
    { line_of_therapy: "1L empiric", population: "adult" },
  ]),
  // Toxicology
  node("acetaminophen-overdose", "Acetaminophen overdose", "Toxicology", "disease", [
    { line_of_therapy: "1L", population: "adult" },
  ]),
  node("salicylate-overdose", "Salicylate (aspirin) overdose", "Toxicology", "disease", [
    { line_of_therapy: "1L", population: "adult" },
  ]),
  node("toxic-alcohol-poisoning", "Toxic alcohol poisoning", "Toxicology", "disease", [
    { line_of_therapy: "1L", biomarker: "methanol / ethylene glycol", population: "adult" },
  ]),
  node("digoxin-toxicity", "Digoxin toxicity", "Toxicology", "disease", [
    { line_of_therapy: "1L", stage: "life-threatening", population: "adult" },
  ]),
  // Allergic / OB / Psychiatric
  node("angioedema", "Acute angioedema", "Immune / Allergic", "syndrome", [
    { line_of_therapy: "1L", biomarker: "ACE-inhibitor / histaminergic", population: "adult" },
    { line_of_therapy: "1L", biomarker: "hereditary (HAE) attack", population: "adult" },
  ]),
  node("preeclampsia-eclampsia", "Preeclampsia with severe features / eclampsia", "Obstetric", "syndrome", [
    { line_of_therapy: "1L", stage: "severe / eclampsia", population: "adult" },
  ]),
  node("serotonin-syndrome", "Serotonin syndrome", "Toxicology", "syndrome", [
    { line_of_therapy: "1L", population: "adult" },
  ]),
  node("neuroleptic-malignant-syndrome", "Neuroleptic malignant syndrome", "Toxicology", "syndrome", [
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
