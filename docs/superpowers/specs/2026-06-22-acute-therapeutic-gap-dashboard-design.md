# Design Spec — Acute Therapeutic Gap Dashboard

**Date:** 2026-06-22
**Status:** For review
**Parent spec:** `/README.md` (BUILD SPEC — Therapeutic Gap Dashboard "Frontier vs Generic"). This document does not restate the README; it records the **decisions, scope, architecture, and definition-of-done** that operationalize it. Where this doc and the README conflict, this doc governs (it reflects user decisions made 2026-06-22).

---

## 1. North Star (unchanged)

For every in-scope condition and stratum, render side by side — with citation-backed provenance and a quantified efficacy delta — the treatment a top hospital gives *today* (`frontier_soc`) versus the best regimen assemblable from *only* marketed-generic molecules (`generic_best`), so the user sees exactly where, and how much, generic-only practice falls behind the frontier.

---

## 2. Locked Decisions (2026-06-22)

| # | Decision | Rationale |
|---|---|---|
| D1 | **Real verified data only. No synthetic/illustrative data anywhere.** | The README's identity is anti-hallucination (A0.2: guessing a drug/patent/generic fact is a *fatal error*). Synthetic data would betray the artifact. Partial coverage with honest empty/`UNVERIFIABLE` states is correct. |
| D2 | **Scope = acute, immediate-intervention conditions where the frontier *is* a drug/procedure.** Conditions whose true frontier is behavioral/lifestyle are **excluded by inclusion-criterion**, not merely deprioritized. | User correction to README §7. Example given: early T2DM's frontier is diet + fasting, not metformin — so it is out of scope. The reasoning discipline ("don't manufacture a drug answer where lifestyle is the real one") is carried into the research itself. |
| D3 | **Stack = Vite + React + TypeScript + Tailwind SPA, reading file-based JSON produced by a Node/TS pipeline.** Not Next.js/Postgres. | User delegated stack to engineer. No server need (no auth, no live DB, no SSR). §3 schema honored exactly as TS types. SQLite only as optional pipeline scratch store. Simplicity-first. |
| D4 | **Try live sources; flag `UNVERIFIABLE` on failure.** | User choice. All four connectors verified reachable 2026-06-22 (see §6). Any source that becomes unreachable for a specific cell → that cell is `UNVERIFIABLE`, never guessed. |
| D5 | **This-session coverage = ~12–16 acute strata verified end-to-end.** Remaining acute ontology listed and rendered honestly as `UNVERIFIABLE`/empty; pipeline re-runnable to expand. | P1 (100% of ~170 GBD causes) is *not truthfully achievable* with real verified data in one session. Honest DoD reframed in §10. |

---

## 3. Scope: The Acute Ontology

### 3.1 Inclusion criteria (a condition is in-scope iff ALL hold)
1. **Acute / time-critical**: presents as an emergency or acute decompensation requiring intervention on the order of minutes–days.
2. **Pharmacotherapy/procedure is the frontier**: the standard of care is a drug or procedure, not primarily a behavioral change.
3. **Not lifestyle-substitutable**: there is no behavioral intervention that a clinician would prefer *instead of* the acute drug at the moment of presentation.

### 3.2 Explicit exclusions (rendered in the UI as an "out of scope by design" note)
- Chronic conditions whose first-line frontier is lifestyle/behavioral (e.g., early type 2 diabetes, uncomplicated essential hypertension, hyperlipidemia, metabolic syndrome). The dashboard states: *"Lifestyle-modifiable conditions are excluded — there the frontier is not a molecule."*
- Note: an **acute decompensation** of an otherwise lifestyle-linked disease *is* in scope (e.g., diabetic ketoacidosis requires insulin *now*; that is acute and non-substitutable).

### 3.3 Candidate seed (to *verify*, not asserted — examples below are the comparison axes the pipeline will substantiate or revise)

| # | Condition (stratum) | Frontier axis (to verify) | Generic-best axis (to verify) | Exercises |
|---|---|---|---|---|
| 1 | Anaphylaxis | IM epinephrine | IM epinephrine (generic) | `R≈1` NEGLIGIBLE — frontier *is* generic |
| 2 | Opioid overdose | naloxone / nalmefene | naloxone (generic) | NEGLIGIBLE |
| 3 | Acute ischemic stroke (≤4.5h / LVO) | tenecteplase + thrombectomy | alteplase (+ thrombectomy) | MODERATE; thrombolytic gap |
| 4 | STEMI | ticagrelor/prasugrel + primary PCI | clopidogrel + heparin (± thrombolysis) | MODERATE |
| 5 | Sepsis / septic shock | norepinephrine + early broad-spectrum; anti-resistant agents for MDR | norepinephrine + generic broad-spectrum | NEGLIGIBLE (non-MDR) / SUBSTANTIAL (MDR) |
| 6 | Status epilepticus | benzodiazepine → newer AED | lorazepam → levetiracetam/valproate (ESETT) | NEGLIGIBLE — reassuring |
| 7 | Acute bacterial meningitis | ceftriaxone + dexamethasone + vancomycin | same (all generic) | NEGLIGIBLE |
| 8 | Anticoagulant-related major bleed | andexanet alfa / idarucizumab (on-patent biologics) | 4F-PCC + vitamin K | SUBSTANTIAL; live Orange/Purple Book + biosimilar toggle |
| 9 | Tumor lysis syndrome | rasburicase (biologic) | allopurinol + hydration | SUBSTANTIAL; biologic/toggle |
| 10 | Febrile neutropenia | cefepime/pip-tazo + G-CSF (filgrastim) | same with biosimilar G-CSF | toggle-sensitive |
| 11 | Chemo-induced N/V (acute, high-emetogenic) | NK1 (fosaprepitant) + palonosetron + olanzapine | ondansetron + dexamethasone + olanzapine | MODERATE |
| 12 | Postpartum hemorrhage | oxytocin + TXA (+ carbetocin) | oxytocin + TXA + misoprostol | NEGLIGIBLE |
| 13 | Hypertensive emergency | clevidipine | nicardipine / labetalol / nitroprusside | NEGLIGIBLE/MODERATE |
| 14 | Acute severe pain (cancer crisis) | IV opioid titration | morphine/hydromorphone (generic) | NEGLIGIBLE |
| 15 | Acute pulmonary embolism (high-risk) | catheter-directed/systemic thrombolysis + DOAC | alteplase + heparin→warfarin | MODERATE |
| 16 | Acute agitation (behavioral emergency) | IM olanzapine / inhaled loxapine | IM haloperidol + lorazepam (generic) | NEGLIGIBLE |

Final seed = the 12–16 that verify cleanly within session budget; any that cannot be verified are kept in the ontology and rendered `UNVERIFIABLE`.

### 3.4 Burden tagging
Each DiseaseNode carries real, **cited** burden figures. Where a clean GBD Level-3 cause exists (ischemic stroke, ischemic heart disease, lower-respiratory infections), use GBD 2021 DALYs. Where the acute entity is not a GBD Level-3 cause (sepsis, anaphylaxis, status epilepticus, PPH, TLS), use the best **published** burden estimate (e.g., Rudd et al. 2020 *Lancet* for sepsis) and cite it. **DALYs are never fabricated**; if no defensible figure exists, `burden` is null and the node sorts last with a visible "burden unverified" flag.

---

## 4. Architecture

Three units with clean boundaries; each independently understandable and testable.

```
generics_therapeutic_dashboard/
├── pipeline/          # Node + TS. The §8 eight-step record build. Re-runnable.
│   ├── connectors/    #   orange-book.ts, purple-book.ts, openfda.ts, paperclip.ts, gbd.ts
│   ├── engines/       #   generic-availability (G), soc-extractor + tier-guard, gap (R), confidence (C_cell)
│   ├── schema/        #   TCR types + zod validators (the §3 data model, fail-closed)
│   ├── evidence-log/  #   immutable append-only provenance log
│   └── run.ts         #   orchestrates the queue in burden order
├── data/              # version-controlled JSON the pipeline emits (TCRs, ontology, evidence log)
├── app/               # Vite + React + TS + Tailwind SPA, read-only over data/
│   ├── views/         #   MasterGrid, DeepDive, GapLandscape, FormularySimulator
│   ├── components/    #   GapSpectrumBar, ConfidenceChip, StateBadge, ProvenancePopover
│   └── lib/           #   C_system computation (live, toggle-aware), selectors, types (shared w/ pipeline)
└── docs/superpowers/specs/
```

- **`pipeline` → `data`**: the only writer. Every write carries `{source, retrieved}`; the evidence log is append-only.
- **`app` reads `data`**: never fetches, never computes patent/generic facts — it only *renders* what the pipeline verified, plus the one live computation it owns: `C_system` under the biosimilar toggle (§7 of README), which is a pure re-aggregation of stored `R` values.
- **Shared types**: the TS TCR types live in one place imported by both, so schema drift is impossible.

---

## 5. Data Model

Implemented exactly as README §3 (DiseaseNode, Stratum, TherapeuticComparisonRecord, Regimen, DrugComponent, PatentStatus, GenericStatus, EvidenceRef, GapMetrics) as TypeScript types + **zod** runtime validators. Fail-closed: the pipeline refuses to write a TCR that violates an invariant (§9 below). Two refinements:

- `EvidenceRef` gains `verification: { method, concurring_sources, conflicting_sources, status }` to record Axiom-7 cross-checks mechanically.
- Every populated field is wrapped so the UI can always resolve value → `EvidenceRef[]` in ≤2 clicks (P7). No naked values in the JSON.

---

## 6. Connectors (all verified reachable 2026-06-22)

| README §4/§5 term | Connector | Mechanism | Verified |
|---|---|---|---|
| `t_cliff` (Orange Book patents + exclusivity, small molecule) | **FDA Orange Book data files** `EOBZIP_*.zip` (products/patent/exclusivity .txt) | download + parse; `t_cliff = max expiry over all blocking IP` | ✓ `EOBZIP_2026_05.zip` (1.08 MB) |
| `t_cliff` (biologics, biosimilar exclusivity) | **FDA Purple Book** CSV | download + parse | ✓ reachable (resolve current URL at build) |
| `N_gen` (marketed ANDAs / NDC status) | **openFDA** `/drug/drugsfda`, `/drug/ndc` | REST query | ✓ JSON returned |
| `S` (shortage) | **openFDA** `/drug/shortages` (+ ASHP if reachable) | REST query | ✓ JSON returned |
| `frontier_soc` (guidelines, FDA labels, landmark RCTs) | **paperclip** `/papers` (PMC), `/fda/us` (labels), `/trials` | search + map/reduce | ✓ live (2026 Cochrane review returned) |
| `emerging` | **paperclip** `/papers` (bioRxiv/medRxiv) + `/trials` phase 2/3 | search routed by intent | ✓ |
| Adversarial verification (Axiom 7) | **paperclip repos** `add`→`commit`→`[OK]/[X]` | claim verification against full text, in parallel | ✓ (per skill) |
| `DALYs` (burden) | **GBD via paperclip/PMC** + published estimates | cited figures | ✓ |

**Source binding is exact** (README §4). No term is inferred from prose. Tier-0 (preprint) passages are blocked from SoC cells in code, not by convention.

---

## 7. Engines

1. **`G(d)` — generic availability** (README §4): `G(d) = 1[t_now > t_cliff] · 1[N_gen ≥ 1] · 1[¬S]`. Each indicator bound to its connector. Correctly rejects: expired-but-never-launched, approved-but-unmarketed, in-shortage. Returns the three sub-results + provenance, not just the boolean, so the UI can explain *why* a drug failed.
2. **`generic_best` optimizer**: among regimens whose every component has `G(d)=1`, pick the one maximizing `R`. Multi-drug generic regimens allowed. The `treat_biosimilars_as_generic` toggle flips whether biosimilar-only biologics pass `G`.
3. **SoC extractor + tier guard** (README §5): guideline → preferred regimen → confirm FDA approval (label) → anchor landmark RCT. **Tier classifier hard-blocks tier-0 → SoC** (throws). A SoC cell with only tier 3–5 → `PROVISIONAL`.
4. **Gap metric `R`** (README §6): three evidence paths — `head_to_head` (direct), `network_meta` (NMA vs common comparator `c_0`, widened CI), `indirect_cross_trial` (range + confidence penalty). Ordinal `gap_class` binning. `R` rendered as range when not head-to-head.
5. **Confidence `C_cell = T · A · R_ec`** (README §9): tier weight × agreement fraction × recency decay.

---

## 8. Verification (Axiom 7, mechanical)

For each critical claim (frontier drug, generic drug, each `t_cliff`): a second independent source is consulted. Literature claims use **paperclip repos**: `repo add <id> "<claim>"` → `repo commit` → cite only `[OK]`. Patent/generic facts cross-check Orange/Purple Book against openFDA marketed status. **Disagreement → `REVIEW` flag, surfaced in UI, never auto-resolved.** Concurrence feeds the agreement factor `A` in `C_cell`.

---

## 9. Fail-Closed Invariants (enforced in the pipeline writer)

- No cell without ≥1 structured `EvidenceRef` (Axiom 4).
- SoC cell without a Tier-1/2 source → `PROVISIONAL`.
- Patent/generic status not traceable to Orange/Purple/FDA → `UNVERIFIABLE` (never a guess).
- Source disagreement on a critical claim → `REVIEW` (blocks "verified" badge).
- `last_verified` older than the domain re-verification interval → `STALE`, re-queued.
- `investigational` status can never occupy `frontier_soc`.

---

## 10. Frontend (README §10)

Four views: **Master Grid** (virtualized; gap-spectrum bars per row; sort/filter by system, gap, modality, generic-availability, confidence) → **Disease Deep-Dive** (side-by-side regimen cards, efficacy + CI + named endpoint `Y`, `R` + evidence-quality tag, per-drug patent cliffs, full citation list, partitioned **Emerging** band) → **Gap Landscape** (the hero: scatter on burden `w_i` × gap `1−R`, point size = mortality; upper-right = "where generic-only kills") → **Formulary Simulator** (`treat_biosimilars_as_generic` toggle + "exclude shortaged"; recomputes `C_system` live with per-system delta).

**Provenance UX**: every value hover/click-traceable to its `EvidenceRef` in ≤2 clicks (P7); per-cell `C_cell` chip + `Verified ✓ / Review ⚠ / Provisional ◑ / Unverifiable ∅` badge always visible.

**Design direction** (README §10.3): clinical-intelligence terminal, not marketing page. Instrument-panel neutrals (`--ink:#0B0E14`, `--panel:#141A24`, `--line:#26303E`, `--text:#D7E0EA`) + diverging clinical gap scale (`--gap-low:#3FB68B` → `--gap-mid:#E0B341` → `--gap-high:#D9534F`) as the *only* saturated color. Three type roles: precise grotesque display, readable text face, **monospace for all numerics** (tabular figures mandatory). Signature element = the **gap spectrum bar**. Quality floor: responsive/mobile, visible keyboard focus, reduced-motion respected.

---

## 11. Honest Definition of Done (reframes README §13)

For **every cell that exists**, P2–P7 hold exactly:
- **(P2)** every `frontier_soc` traces to ≥1 Tier-1/2 source; zero SoC cells reference a preprint (enforced in code).
- **(P3)** every `generic_best` component has `G(d)=1` with structured provenance for `t_cliff`, `N_gen`, `S`.
- **(P4)** every TCR carries `R` + evidence-quality tag + CI + non-null `C_cell`.
- **(P5)** no `UNVERIFIABLE` cell is unflagged; no `REVIEW` conflict auto-resolved.
- **(P6)** Gap Landscape renders all *populated* diseases on `(w_i, 1−R)`; Formulary Simulator recomputes `C_system` live under the toggle.
- **(P7)** every rendered value traceable in ≤2 clicks to its `EvidenceRef`.

**P1 is explicitly reframed**: not "100% of ~170 GBD causes" (impossible with real data in one session without fabrication), but **"100% of the in-scope acute seed verified, and 100% of unbuilt nodes visibly flagged `UNVERIFIABLE` — zero silent gaps."** Coverage is stated plainly in the UI.

---

## 12. Build Phases (map to README §12)

- **P1 Schema & ontology** — TCR + DiseaseNode/Stratum TS types + zod; acute ontology with inclusion/exclusion criteria; burden tagging (cited); burden-ordered queue.
- **P2 Determination engines** — `G(d)` wired to Orange/Purple/openFDA; SoC extractor + tier guard; connector layer with retry→`UNVERIFIABLE`.
- **P3 Gap & evidence** — `R` (3 paths) + CI; `C_cell`; fail-closed invariants; paperclip wiring for SoC + emerging + verification.
- **P4 Pipeline run** — execute eight-step build across the seed in burden order (parallelized via subagents, one stratum each); adversarial cross-verify; populate `REVIEW`/`PROVISIONAL`/`UNVERIFIABLE`.
- **P5 Frontend** — 4 views + provenance UX + biosimilar toggle + `C_system`.
- **P6 Hardening** — staleness/re-verification scheduler; coverage audit; mobile/a11y floor.

---

## 13. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Live research per stratum is slow (dozens of paperclip + FDA calls). | Parallelize P4 via subagents (one stratum per agent, returns a validated TCR JSON). Cap seed at what verifies in budget; flag the rest. |
| Guideline full-text may be paywalled. | Use PMC-indexed guideline publications + FDA labels + landmark RCTs; if the controlling guideline statement is unreachable, mark `PROVISIONAL` with the best available tier. |
| Orange/Purple Book name-matching to INN/brand is fuzzy. | Match on application number + active ingredient; cross-check openFDA `openfda.generic_name`; disagreement → `REVIEW`. |
| `R` across heterogeneous endpoints can mislead. | Ordinal `gap_class` is primary; two-decimal `R` de-emphasized; CI always shown; evidence-quality tag always visible. |
| Coverage could read as "complete" when it isn't. | Explicit coverage statement in UI; unbuilt nodes rendered as visible `UNVERIFIABLE`, never omitted silently. |

---

## 14. Open Questions (none blocking — defaults chosen)

- Re-verification intervals per domain (λ in `C_cell`): default — oncology/antimicrobial 1 yr, stable emergency drugs 3 yr. Tunable.
- ASHP shortage list (secondary to FDA): include if reachable without auth; else FDA-only with a note.
