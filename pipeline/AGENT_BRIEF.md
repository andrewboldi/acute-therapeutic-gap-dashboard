# Research Agent Brief — Build ONE verified Therapeutic Comparison Record set

You are building **real, citation-backed** data for an acute-care "frontier vs generic" dashboard. Your output is consumed by code and validated with a strict zod schema — invalid JSON is rejected. **Never guess a clinical or regulatory fact.** If you cannot verify something, mark it `UNVERIFIABLE` / `null`, never invent it. Guessing a drug, dose, efficacy number, or generic status is a fatal error.

## Your inputs (already on disk)
- **`data/drug-facts.json`** — REAL FDA patent/generic facts I already resolved (Orange Book `t_cliff`, openFDA marketed-generic count `nGen`, shortage `S`, and `generic_available_strict` / `generic_available_biosim`). **Use these verbatim for generic-availability.** Each drug: `{ inn, modality, tCliff, nGen, shortage, generic_available_strict, generic_available_biosim, exclusivityExpiry?, biosimilarsMarketed? }`. If a drug you need is absent, query openFDA yourself (below) and cite it.
- **`paperclip`** CLI — full-text papers, FDA labels, trials. **Run `paperclip skill` first.** Use `-s pmc` for guidelines/RCTs, `-s fda`/`/fda/us` for labels, `-s trials` + `-s biorxiv`/`-s medrxiv` for emerging. Use a repo (`repo init` → `repo add <id> "claim"` → `repo commit` → `repo status`) to **verify** each key claim; cite only `[OK]`.
- **openFDA** via curl, e.g. `curl -s 'https://api.fda.gov/drug/shortages.json?search=generic_name:"<x>"&limit=5'`, `.../drug/drugsfda.json?search=openfda.generic_name:"<x>"&limit=50`.
- **WebFetch** for guideline text (AHA/ASA, ACC/AHA, Surviving Sepsis, NCCN, ASCO, etc.) when not in PMC.

## The two columns (never collapse them)
- **`frontier_soc`** = what a top US hospital does *today* for this exact stratum, from the **controlling guideline** (Tier 1) confirmed by **FDA label** (Tier 2) and anchored to the **landmark RCT** (Tier 3). A preprint may NEVER back this cell.
- **`generic_best`** = the best regimen assemblable from molecules with `generic_available = true` (per `data/drug-facts.json`). Optimize efficacy retention `R` subject to every component being generic-available. If the frontier regimen is *itself* entirely generic, then `generic_best == frontier_soc` and `R = 1` — say so plainly; do not invent a gap. If no generic regimen is assemblable, `generic_best = null`.

## Authority tiers (for every EvidenceRef.authority_tier)
`1` practice guideline (NCCN/ASCO/AHA-ASA/ACC-AHA/Surviving Sepsis/IDSA/etc.) · `2` FDA label/DailyMed · `3` landmark phase-3 RCT · `4` systematic review/meta-analysis/Cochrane · `5` observational. **`0` = preprint/phase-1-2/abstract → allowed ONLY in `emerging`, never in a SoC cell.**

## The gap metric R (§6)
`R = E_gen / E_front`, both measured vs the SAME common comparator `c_0` on the SAME primary endpoint `Y`. Endpoint encodings: mortality/events → RRR; time-to-event (OS/PFS) → `1 − HR` or Δmedian; continuous (e.g. seizure cessation %, FEV₁) → absolute change; response → ΔORR.
- If a **head-to-head** trial exists → `evidence_quality: "head_to_head"`, R is a point.
- If only separate trials vs `c_0` → `"network_meta"` (give R as `[lo,hi]`).
- If only indirect → `"indirect_cross_trial"` (R as `[lo,hi]`, wider).
gap_class: R≥0.90 NEGLIGIBLE · 0.70–0.90 MODERATE · 0.40–0.70 SUBSTANTIAL · <0.40 TRANSFORMATIVE.

## Adversarial verification (Axiom 7) — REQUIRED
For the frontier drug, the generic drug, and the gap claim: confirm against a **second independent source**. Record it in that EvidenceRef's `verification`: `{ method, concurring_sources, conflicting_sources, status: "concur"|"conflict"|"single" }`. If sources disagree, set `status:"conflict"` (the writer will flag the record `REVIEW`).

**Use a UNIQUE paperclip repo** — run `paperclip repo init wave-<disease_id>` (or `repo checkout -` to work without one) so concurrent agents don't cross-contaminate a shared repo. If repo verification is flaky, verify by reading the line-numbered full text directly and cite those lines — that is equally valid.

## Burden block — for consistent weighting
`mortality` MUST be **absolute annual deaths** as an integer (state global or US; GLOBAL preferred for GBD comparability). Per-capita rates, "per million", or case-fatality percentages are NOT usable for weighting — if that's all you can cite, put it in the evidence citation text and set `mortality: null`. Set `dalys` to GBD 2021 DALYs only if a clean GBD cause exists, else null. Always attach a cited `evidence` ref.

## OUTPUT — write exactly one file: `data/tcrs-raw/<disease_id>.json`
Shape (validated):
```jsonc
{
  "disease_id": "<kebab-case slug you choose, unique>",
  "node": {                        // REQUIRED for any condition NOT already in the dashboard
    "name": "<human-readable disease/symptom name>",
    "system": "<organ system / GBD chapter, e.g. 'Cardiovascular', 'Oncology', 'Mental health', 'Infectious'>",
    "type": "disease" | "symptom" | "syndrome",
    "chronicity": "acute" | "chronic",   // emergency/decompensation vs ongoing management
    "lifestyle_modifiable": <bool>       // TRUE iff the genuine first-line frontier is behavioral/lifestyle (diet, exercise, fasting, abstinence) and drugs are adjunct/second-line — e.g. early T2DM, uncomplicated HTN, obesity, MASLD. These are INCLUDED but get filtered out of the drug-frontier view. For these, set frontier_soc honestly to the lifestyle-anchored standard and note pharmacotherapy's adjunct role.
  },
  "burden": {                      // cited disease burden (for weighting + Gap Landscape)
    "dalys": <number|null>,        // GBD 2021 DALYs if a clean cause exists, else best PUBLISHED estimate, else null
    "mortality": <number|null>,    // ABSOLUTE annual deaths (global preferred) if citable, else null
    "evidence": <EvidenceRef>      // the cited source for the above (GBD paper, Lancet, etc.)
  },
  "tcrs": [                         // one TCR per stratum you were given
    {
      "disease_id": "<same>",
      "stratum": { "line_of_therapy": "...", "biomarker": "...?", "stage": "...?", "population": "...?" },
      "frontier_soc": <Regimen>,
      "generic_best": <Regimen|null>,
      "emerging": [<Regimen>],      // preprint/pipeline, may be []
      "gap": <GapMetrics|null>,
      "guideline_anchor": [<EvidenceRef>],   // ≥1 Tier-1/2
      "confidence": null,           // leave null — computed downstream
      "last_verified": "2026-06-22",
      "state": "verified"           // your best guess; the writer re-derives it
    }
  ]
}
```
`Regimen` = `{ "drugs":[DrugComponent], "mechanism_class":"...", "efficacy":{ "endpoint":"<Y>", "value":<number|[lo,hi]>, "ci":[lo,hi]?, "comparator":"<c_0>", "trial_ref":<EvidenceRef>? }, "safety":{ "key_toxicities":[".."], "discontinuation_rate":<number>? }, "cost":{ "wac_monthly":<number>?, "generic_price_monthly":<number>?, "source":<EvidenceRef>? }?, "status":"approved"|"guideline_preferred"|"investigational", "evidence":[<EvidenceRef>] }` (≥1 evidence).
`DrugComponent` = `{ "inn":"...", "brand":"...?", "modality":"small_molecule"|"biologic"|"cell_gene"|"device_combo", "patent_status":{ "orange_book_patents":[{ "patent_no":"..","expiry":"YYYY-MM-DD","use_code":"..?" }], "purple_book":{"ref_product":"..","exclusivity_expiry":"YYYY-MM-DD?","biosimilars":[".."]}?, "cliff_date":"YYYY-MM-DD"|null, "sources":[<EvidenceRef>], "retrieved":"2026-06-22" }, "generic_status":{ "generic_available":<bool|null>, "n_anda_marketed":<int|null>, "biosimilars_marketed":<int|null>, "in_shortage":<bool|null>, "first_generic_date":"YYYY-MM-DD?", "sources":[<EvidenceRef>], "retrieved":"2026-06-22" } }`.
`EvidenceRef` = `{ "source_type":"guideline"|"fda_label"|"systematic_review"|"rct"|"observational"|"preprint", "authority_tier":0-5, "citation":"Authors. Title. Journal year.", "doi_pmid":"..?", "url":"https://...", "retrieved":"2026-06-22", "corpus_tag":"pmc"|"fda"|"clinicaltrials"|"biorxiv"|"medrxiv"|"orange_book"|"openfda"|"gbd", "verification":{...}? }`

**Fill `patent_status` / `generic_status` for each drug FROM `data/drug-facts.json`:**
- `cliff_date` ← `tCliff` (or `null` if `UNVERIFIABLE`); copy `tCliffBlockers` into `orange_book_patents`.
- `n_anda_marketed` ← `nGen` (or `null`).
- `in_shortage` ← `shortage`. **Keep this SEPARATE from availability** — a shortage is handled by the dashboard's "exclude shortaged" toggle, not by erasing the generic.
- `generic_available` = **does a marketed generic exist** (independent of shortage): small molecule → `nGen ≥ 1` is `true`; biologic → `biosimilarsMarketed ≥ 1` is `true`. If the gating count is `UNVERIFIABLE`, set `generic_available: null` (→ cell becomes UNVERIFIABLE, which is correct). So epinephrine (27 generics, in shortage) → `generic_available: true, in_shortage: true`.
- Biologics: `biosimilars_marketed` ← `biosimilarsMarketed`, `purple_book.exclusivity_expiry` ← `exclusivityExpiry`. Where drug-facts is `UNVERIFIABLE`, verify biosimilar existence yourself via the FDA Purple Book search page (WebFetch `https://purplebooksearch.fda.gov`) or authoritative literature and cite it; if you cannot, set `generic_available: null`.

## Hard rules (the schema enforces these — violating = rejected)
1. Every regimen has ≥1 `evidence` ref. No naked cells.
2. No `authority_tier: 0` anywhere in `frontier_soc` or `generic_best` evidence.
3. Every URL is real and resolves. Every citation is a real paper/label/trial you actually read via paperclip or fetched.
4. Generic-availability copied from `data/drug-facts.json` or your own cited openFDA query — never asserted from memory.
5. If frontier == generic (same molecules), `gap.efficacy_retention = 1`, `gap_class = "NEGLIGIBLE"`. Don't manufacture a gap.

When done, return a 4-6 line summary: the stratum, frontier vs generic regimens, R + gap_class, and any UNVERIFIABLE/REVIEW flags. Do not paste the JSON in your reply — just write the file.
