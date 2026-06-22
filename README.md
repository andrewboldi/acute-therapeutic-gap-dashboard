# Acute Therapeutic Gap Dashboard — *Frontier vs Generic*

For acute, immediate-intervention conditions where the frontier of care **is** a drug or procedure, this dashboard renders — side by side, with citation-backed provenance and a quantified efficacy delta — the treatment a top hospital gives **today** versus the best regimen assemblable from **only marketed-generic molecules**. So you can see exactly where, and how much, generic-only practice falls behind the frontier.

**Real, cross-verified data only.** No synthetic values anywhere. Patent/generic facts come from the live FDA **Orange Book**, **openFDA**, and **Purple Book**; clinical claims from practice guidelines, FDA labels, and landmark RCTs read full-text. Anything not traceable to a structured source is flagged `Unverifiable`, never guessed. Conditions whose true frontier is *behavioral* (e.g. early type-2 diabetes → diet/fasting) are **excluded by design** — there the frontier is not a molecule.

> 16 / 16 acute nodes · 18 verified strata · 0 review/provisional/unverifiable · C_system 91.3% · DoD P2–P7 ✅ · 86 tests ✅

![Master Grid](docs/img/grid.png)

## What it shows

**Master Grid** — every stratum grouped by organ system, with the signature **gap-spectrum bar** (frontier anchored right, generic-best positioned by efficacy retention `R`), confidence chips, and `Verified / Review / Provisional / Unverifiable` state badges.

**Disease Deep-Dive** — side-by-side regimen cards with mechanism, efficacy + CI on the named endpoint, the computed `R` and its evidence-quality tag, per-drug patent-cliff dates, full linked citations, and a partitioned **Emerging** band (preprints/pipeline, styled as unproven).

![Deep-Dive](docs/img/deepdive.png)

**Gap Landscape** — every weighted disease on **burden `wᵢ`** × **gap `1 − R`**, point size = mortality. The upper-right quadrant is where generic-only practice falls furthest behind on the highest-burden conditions (here: drug-resistant sepsis).

![Gap Landscape](docs/img/landscape.png)

**Formulary Simulator** — the **Allow biosimilars** and **Exclude shortaged** toggles recompute the system-wide retention `C_system` live, with the per-organ-system delta.

![Formulary Simulator](docs/img/simulator.png)

## Findings that fell out of the real data

- **Drug shortages collapse acute care.** Excluding generics in live FDA shortage drops `C_system` from **91.3% → 52.6%**; the entire **Cardiovascular** contribution (STEMI) goes to **0%** because its generic-only pathway depends on heparin, which is in active shortage. Epinephrine, dexamethasone, lorazepam, morphine are all in shortage too.
- **`ticagrelor` is now generic** (market entry ~2024 via settlements despite a 2036-listed pediatric patent) — closing the STEMI antiplatelet gap to `R ≈ 1`.
- **`andexanet alfa` was withdrawn from the US market** (Dec 2025); the anticoagulant-reversal biologics have **no** generic substitute → genuine `TRANSFORMATIVE` gaps.
- For most acute emergencies (anaphylaxis, status epilepticus, sepsis, meningitis, postpartum hemorrhage, severe pain) the **frontier already IS generic** — `R ≈ 1`, no gap to manufacture.

## Quickstart

```bash
npm install
npm test            # engine / schema / aggregation unit tests (86)
npm run dev         # Vite dev server → open the printed localhost URL
```

The app reads `data/dashboard.json` (committed). To rebuild it from source:

```bash
npm run resolve-facts   # live FDA: Orange Book t_cliff + openFDA N_gen/shortage → data/drug-facts.json
npm run finalize        # validate raw TCRs (fail-closed) → confidence, coverage, C_system, DoD audit → data/dashboard.json
```

## Architecture

```
packages/shared/   §3 TCR types + tier table + C_system engine — imported by BOTH sides (no schema drift)
pipeline/          Node/TS. Fetches real data, runs the engines, emits validated JSON. Re-runnable.
app/               Vite + React + Tailwind SPA. Read-only over data/. Owns one live compute: C_system.
data/              Pipeline output (committed): dashboard.json, drug-facts.json, tcrs/, evidence-log.ndjson
docs/              BUILD_SPEC.md (the operating manual), superpowers/ (design + plan)
```

The **engines** are the algorithmic core and are exhaustively unit-tested: `G(d)` generic-availability (all three §4 failure modes — expired-but-unlaunched, approved-but-unmarketed, in-shortage — plus the biosimilar toggle), the gap metric `R` (head-to-head / network-meta / indirect), confidence `C_cell = T·A·R_ec`, the authority-tier classifier that hard-blocks preprints from standard-of-care cells, and the fail-closed writer that derives each cell's state and refuses to persist any axiom violation.

## Documentation

- **[`docs/BUILD_SPEC.md`](docs/BUILD_SPEC.md)** — the full build spec (data model, axioms, algorithms, definition-of-done).
- **[`RUNNING.md`](RUNNING.md)** — architecture + provenance guide and how the pipeline produces `data/`.
- **[`docs/superpowers/`](docs/superpowers/)** — the design spec and task-by-task implementation plan.

## Honest scope

This is the **acute seed**, not all ~170 GBD causes — a deliberate choice of real-verified-but-partial over synthetic-but-complete (the spec's own anti-hallucination thesis, applied honestly). Unbuilt nodes render as visible `Unverifiable`, never omitted; the pipeline is re-runnable to expand. The biosimilar toggle is near-flat for this seed by design — the acute frontier biologics have no marketed biosimilar; biosimilars chiefly recover *chronic* oncology/immunology gaps, which are out of scope.

---

*Data sources: FDA Orange Book · FDA Purple Book · openFDA (Drugs@FDA, NDC, Shortages) · PubMed/PMC · ClinicalTrials.gov. Not medical advice.*
