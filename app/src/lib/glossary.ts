// Hover-to-define glossary for the medical/pharmacy jargon used across the
// dashboard. Keys are matched case-insensitively for prose; the value is the
// plain-language definition shown on hover.
export const GLOSSARY: Record<string, string> = {
  // ── core metrics ──
  frontier: "The frontier standard of care — the most effective treatment in current guidelines for a condition, whether or not it is generic (often a newer on-patent drug or procedure).",
  R: "Efficacy retention: how much of the frontier treatment's benefit the best generic-only regimen keeps, R = E_generic / E_frontier on the same endpoint vs the same comparator (1.0 = identical, 0 = none).",
  "efficacy retention": "How much of the frontier treatment's benefit the best generic-only regimen keeps (R = generic ÷ frontier on the same endpoint).",
  "C_system": "System-wide retention: the burden-weighted fraction of standard-of-care effectiveness that survives if only generics were available (Σ wᵢ·Rᵢ over diseases).",
  NEGLIGIBLE: "Gap class R ≥ 0.90 — generics retain essentially all of the frontier's benefit.",
  MODERATE: "Gap class 0.70 ≤ R < 0.90 — generics retain most, but a meaningful gap remains.",
  SUBSTANTIAL: "Gap class 0.40 ≤ R < 0.70 — generics fall well short of the frontier.",
  TRANSFORMATIVE: "Gap class R < 0.40 — the frontier is transformative and generics retain little of its benefit.",
  "absolute efficacy": "How good a treatment is on its own — curative → disease-modifying → symptomatic → marginal → supportive — as opposed to R, which only compares generic vs frontier.",
  curative: "Eliminates the disease or restores normal life expectancy.",
  "disease-modifying": "Substantially alters the disease course (a large durable outcome gain), but not a cure.",
  symptomatic: "Controls symptoms without changing the underlying disease course.",
  marginal: "Only a small or modest benefit.",
  supportive: "Supportive/palliative care; no disease-specific efficacy.",
  "head-to-head": "Both treatments compared directly in the same randomized trial — the strongest basis for the gap.",
  "head_to_head": "Both treatments compared directly in the same randomized trial — the strongest basis for the gap.",
  "network meta-analysis": "Indirect comparison across multiple trials sharing a common comparator (weaker than a direct head-to-head trial).",
  network_meta: "Indirect comparison across multiple trials sharing a common comparator (weaker than a direct head-to-head trial).",
  indirect_cross_trial: "Effectiveness estimated by comparing separate trials that were not designed to be compared — the weakest evidence tier; shown as a range.",
  "authority tier": "Source-quality rank: 1 = practice guideline, 2 = FDA label, 3 = landmark RCT, 4 = systematic review, 5 = observational, 0 = preprint (barred from standard-of-care).",
  // ── states ──
  Verified: "Backed by a Tier-1/2 source (guideline or FDA label), cross-checked, no conflict.",
  Provisional: "Only lower-tier evidence (RCT / review / observational) backs the standard-of-care cell — no guideline or FDA label.",
  Review: "Independent sources disagree on a key claim — flagged for human review, never auto-resolved.",
  Unverifiable: "A patent/generic fact could not be traced to a structured source — flagged, never guessed.",
  // ── regulatory ──
  ANDA: "Abbreviated New Drug Application — the FDA pathway for a small-molecule generic; the count of marketed ANDAs is how we confirm a generic exists.",
  NDA: "New Drug Application — the FDA approval pathway for a brand-name small-molecule drug.",
  BLA: "Biologics License Application — the FDA approval pathway for a biologic (and, via 351(k), a biosimilar).",
  biosimilar: "A near-identical follow-on of an off-patent biologic, approved via FDA's 351(k) pathway — the biologic analogue of a generic (but regulatorily distinct).",
  "351(k)": "The FDA pathway for approving a biosimilar to a reference biologic.",
  generic: "A bioequivalent copy of an off-patent small-molecule drug (approved via ANDA) — interchangeable and low-cost.",
  "Orange Book": "FDA's list of approved drugs with their patents and exclusivities — the source for the patent-cliff date.",
  "Purple Book": "FDA's list of licensed biologics and their biosimilars/exclusivity.",
  "patent cliff": "The latest expiry across all patents and exclusivities blocking generic entry (t_cliff) — the last blocker to fall.",
  "t_cliff": "Patent-cliff date: the latest expiry across all blocking patents/exclusivities for a drug.",
  exclusivity: "An FDA-granted period of market protection independent of patents that can delay generic/biosimilar entry.",
  openFDA: "The FDA's open data API — source for marketed-generic counts, NDC, and drug-shortage status.",
  shortage: "Listed on the FDA drug-shortage database — a generic that exists on paper but may be unstockable.",
  "multi-source": "An off-patent biologic marketed by ≥2 independent manufacturers (e.g. regular insulin) — generically available without a formal biosimilar.",
  DailyMed: "NIH's database of FDA-approved drug labeling — used to confirm an indication.",
  // ── modalities ──
  small_molecule: "A conventional chemically-synthesized drug — can have true generics (ANDA).",
  biologic: "A large protein/antibody drug made in living cells — copied only by biosimilars (351(k)), not generics.",
  "monoclonal antibody": "A lab-made antibody targeting one specific molecule; a biologic.",
  mAb: "Monoclonal antibody — a lab-made antibody drug (a biologic).",
  ADC: "Antibody-drug conjugate — a monoclonal antibody linked to a cytotoxic payload for targeted chemotherapy.",
  "cell_gene": "Cell or gene therapy — e.g. CAR-T or one-time gene replacement; typically on-patent with no generic.",
  // ── endpoints ──
  OS: "Overall survival — time from treatment to death; the gold-standard cancer endpoint.",
  PFS: "Progression-free survival — time without the disease worsening.",
  HR: "Hazard ratio — relative rate of an event (death/progression) vs the comparator; HR < 1 favors the treatment.",
  RRR: "Relative risk reduction — the proportional drop in event rate vs the comparator.",
  ORR: "Objective response rate — fraction of patients whose tumor shrinks by a defined amount.",
  CR: "Complete response — disappearance of all detectable disease.",
  DOR: "Duration of response.",
  DFS: "Disease-free survival.",
  SVR: "Sustained virologic response — undetectable virus after hepatitis-C treatment, i.e. cure.",
  ARR: "Annualized relapse rate (in multiple sclerosis).",
  DALY: "Disability-Adjusted Life Year — one lost year of healthy life (years of life lost + years lived with disability); the burden-weight unit used to rank how much each condition matters.",
  DALYs: "Disability-Adjusted Life Year — one lost year of healthy life (years of life lost + years lived with disability); the burden-weight unit used to rank how much each condition matters.",
  YLD: "Years lived with disability — the non-fatal portion of disease burden.",
  YLL: "Years of life lost to premature death.",
  GBD: "Global Burden of Disease — the IHME study quantifying disease burden worldwide.",
  HbA1c: "Glycated hemoglobin — a 3-month average blood-glucose marker for diabetes control.",
  LDL: "Low-density lipoprotein cholesterol — the main lipid target for cardiovascular risk.",
  eGFR: "Estimated glomerular filtration rate — a measure of kidney function.",
  PASI: "Psoriasis Area and Severity Index — psoriasis severity score (PASI-90 = 90% clearance).",
  "Y-BOCS": "Yale-Brown Obsessive Compulsive Scale — OCD symptom severity score.",
  mRS: "Modified Rankin Scale — stroke disability outcome (0 = none, 6 = death).",
  CIWA: "Clinical Institute Withdrawal Assessment — alcohol-withdrawal severity score.",
  // ── drug classes ──
  TKI: "Tyrosine kinase inhibitor — an oral targeted cancer drug blocking a specific signaling enzyme.",
  EGFR: "Epidermal growth factor receptor — a lung-cancer driver mutation targeted by specific TKIs.",
  ALK: "Anaplastic lymphoma kinase — a lung-cancer driver rearrangement targeted by specific TKIs.",
  "PD-1": "Programmed death-1 — an immune checkpoint; anti-PD-1 antibodies unleash T-cells against tumors.",
  "PD-L1": "Programmed death-ligand 1 — tumor marker predicting response to checkpoint immunotherapy.",
  "CTLA-4": "An immune checkpoint blocked by ipilimumab to boost anti-tumor immunity.",
  "CDK4/6": "Cyclin-dependent kinases 4/6 — blocked by oral inhibitors in HR+ breast cancer.",
  PARP: "Poly-ADP-ribose polymerase — a DNA-repair enzyme blocked by oral inhibitors (maintenance in ovarian cancer).",
  VEGF: "Vascular endothelial growth factor — drives tumor blood vessels; blocked by bevacizumab/anti-VEGF drugs.",
  "anti-VEGF": "Drugs blocking VEGF — used in cancer and (intravitreal) in wet AMD/diabetic macular edema.",
  BTK: "Bruton tyrosine kinase — blocked by oral inhibitors in CLL and other B-cell cancers.",
  ARNI: "Angiotensin receptor-neprilysin inhibitor (sacubitril/valsartan) — a heart-failure pillar.",
  SGLT2i: "Sodium-glucose cotransporter-2 inhibitor — a drug class with heart-failure, kidney, and glucose benefit.",
  "GLP-1": "Glucagon-like peptide-1 receptor agonist — incretin drugs (e.g. semaglutide) with glucose, weight, and CV benefit.",
  "DPP-4": "Dipeptidyl peptidase-4 inhibitor — an oral incretin-enhancing diabetes drug.",
  MRA: "Mineralocorticoid receptor antagonist (e.g. spironolactone) — a heart-failure/blood-pressure drug.",
  DOAC: "Direct oral anticoagulant (apixaban, rivaroxaban…) — warfarin alternatives needing no INR monitoring.",
  ARSI: "Androgen receptor signaling inhibitor (abiraterone, enzalutamide) — prostate-cancer hormonal therapy.",
  ADT: "Androgen deprivation therapy — testosterone-lowering treatment for prostate cancer.",
  DMARD: "Disease-modifying antirheumatic drug — slows autoimmune joint damage (e.g. methotrexate).",
  csDMARD: "Conventional synthetic DMARD (e.g. methotrexate) — generic first-line for rheumatoid arthritis.",
  DMT: "Disease-modifying therapy — for multiple sclerosis, slows relapses/disability.",
  ICS: "Inhaled corticosteroid — the controller backbone for asthma/COPD.",
  LABA: "Long-acting beta-agonist — a maintenance bronchodilator inhaler.",
  LAMA: "Long-acting muscarinic antagonist — a maintenance bronchodilator inhaler.",
  SABA: "Short-acting beta-agonist (albuterol) — a rescue bronchodilator.",
  PPI: "Proton-pump inhibitor (omeprazole…) — acid-suppressing drug.",
  ERT: "Enzyme replacement therapy — IV biologic replacing a missing enzyme in a rare disease.",
  SRT: "Substrate reduction therapy — an oral drug reducing buildup of a toxic substrate in a metabolic disease.",
  CGRP: "Calcitonin gene-related peptide — blocked by on-patent antibodies/gepants for migraine prevention.",
  "5-HT3": "Serotonin-3 receptor — blocked by '-setron' antiemetics (ondansetron).",
  PAMORA: "Peripherally-acting mu-opioid receptor antagonist — for opioid-induced constipation.",
  CFTR: "Cystic fibrosis transmembrane conductance regulator — the defective protein fixed by on-patent modulators (Trikafta).",
  "anti-TNF": "Tumor necrosis factor inhibitor (adalimumab, infliximab) — biologics for autoimmune disease; many now have biosimilars.",
  "IL-17": "Interleukin-17 inhibitor — a biologic for psoriasis/spondyloarthritis.",
  "IL-23": "Interleukin-23 inhibitor — a biologic for psoriasis/IBD.",
  JAK: "Janus kinase inhibitor — an oral targeted immunosuppressant.",
  TPO: "Thrombopoietin receptor agonist — raises platelets in immune thrombocytopenia.",
  // ── clinical shorthand ──
  SoC: "Standard of care — the current guideline-endorsed routine treatment.",
  "1L": "First-line — the initial treatment given before others.",
  "2L": "Second-line — treatment after the first fails.",
  MDR: "Multidrug-resistant — an organism resistant to multiple antibiotics.",
  ESBL: "Extended-spectrum beta-lactamase — an enzyme making gram-negative bacteria resistant to many beta-lactams.",
  MRSA: "Methicillin-resistant Staphylococcus aureus — a resistant staph infection.",
  VOC: "Vaso-occlusive crisis — the acute pain crisis of sickle cell disease.",
  PCI: "Percutaneous coronary intervention — angioplasty/stenting to open a blocked coronary artery.",
  PLEX: "Plasma exchange (plasmapheresis) — filtering antibodies from blood; a generic-equivalent procedure.",
  IVIG: "Intravenous immunoglobulin — pooled antibody therapy (a biologic).",
};

// Acronyms/phrases the prose-wrapper (GlossText) will auto-link, longest first.
const AUTO_TERMS = Object.keys(GLOSSARY)
  .filter((k) => k.length >= 2 && (/[A-Z0-9]/.test(k) || k.includes(" ")))
  .sort((a, b) => b.length - a.length);

export function lookup(term: string): string | undefined {
  if (GLOSSARY[term]) return GLOSSARY[term];
  const hit = Object.keys(GLOSSARY).find((k) => k.toLowerCase() === term.toLowerCase());
  return hit ? GLOSSARY[hit] : undefined;
}

/** Split a string into [text | {term}] segments for known glossary terms. */
export function glossSegments(text: string): Array<string | { term: string }> {
  if (!text) return [text];
  const escaped = AUTO_TERMS.map((t) => t.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"));
  // ALLCAPS/number acronyms match case-sensitively with boundaries; phrases case-insensitively.
  const re = new RegExp(`(${escaped.join("|")})`, "g");
  const out: Array<string | { term: string }> = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const idx = m.index ?? 0;
    const match = m[0];
    // Avoid matching an acronym inside a longer word (e.g. "OS" in "dose").
    const before = text[idx - 1];
    const after = text[idx + match.length];
    const boundaryOk = !/[A-Za-z0-9]/.test(before ?? "") && !/[A-Za-z0-9]/.test(after ?? "");
    if (!boundaryOk || !lookup(match)) continue;
    if (idx > last) out.push(text.slice(last, idx));
    out.push({ term: match });
    last = idx + match.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out.length ? out : [text];
}
