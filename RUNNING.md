# Running the Acute Therapeutic Gap Dashboard

> The build spec is `docs/BUILD_SPEC.md`; the design + plan are under `docs/superpowers/`. This file is how to run it.

## What this is

A clinical-intelligence dashboard that renders, for **acute, non-lifestyle-modifiable** conditions, the frontier standard-of-care vs the best generic-only regimen, with a quantified, citation-backed efficacy gap — using **only real, cross-verified data**. Conditions whose true frontier is behavioral (e.g. early type-2 diabetes) are excluded by design.

## Quickstart

```bash
npm install
npm test            # all engine/schema/aggregation unit tests
npm run dev         # Vite dev server → open the printed localhost URL
```

The app reads `data/dashboard.json` (committed). To rebuild it from source data, run the pipeline (below).

## Architecture (three units)

```
packages/shared/   TS types (§3 schema) + tier table + C_system engine — imported by BOTH sides
pipeline/          Node/TS. Fetches real data, runs the engines, emits validated JSON. Re-runnable.
app/               Vite + React + Tailwind SPA. Read-only over data/. Owns one live compute: C_system.
data/              Pipeline output (committed): dashboard.json, drug-facts.json, tcrs/, evidence-log.ndjson
```

## The pipeline (how `data/` is produced)

1. **`npm run resolve-facts`** — loads the FDA **Orange Book** (patent/exclusivity → `t_cliff`), queries **openFDA** per drug (marketed-generic count `N_gen`, shortage `S`), and writes `data/drug-facts.json`. These are the §4 generic-availability facts; the research agents consume them so they never guess a regulatory fact.
2. **Research** — one verified Therapeutic Comparison Record (TCR) set per disease stratum is written to `data/tcrs-raw/<id>.json`, following `pipeline/AGENT_BRIEF.md`: the controlling guideline → frontier regimen (confirmed by FDA label + landmark RCT), the best generic-only regimen, the efficacy-retention gap `R`, and adversarial cross-verification (Axiom 7). Literature comes from `paperclip` (PMC / FDA labels / trials).
3. **`npm run finalize`** — validates every raw TCR (fail-closed; rejects schema/axiom violations), derives each cell's state (`verified` / `review` / `provisional` / `unverifiable`), computes per-cell confidence `C_cell`, aggregates burden weights + coverage + `C_system`, runs the §13 Definition-of-Done audit, and writes `data/dashboard.json` + `data/dod-report.json`.

## What the data guarantees (and doesn't)

- **Real only.** No synthetic values anywhere. Any fact not traceable to a structured source (Orange/Purple Book, openFDA) or read full-text via paperclip is flagged `UNVERIFIABLE`, never invented (README A0.2).
- **Honest coverage.** Only the verified acute seed is populated; every other in-scope node renders as a visible `Unverifiable` row — zero silent gaps. Re-run the pipeline to expand coverage.
- **Provenance everywhere.** Every value is traceable in ≤2 clicks to its `EvidenceRef` (hover/click any underlined value or the citation chips).

## The three views

- **Master Grid** — every stratum, grouped by organ system, with the signature **gap-spectrum bar** (frontier anchored right, generic-best positioned by `R`).
- **Gap Landscape** — burden `w_i` × gap `1 − R`, point size = mortality. Upper-right = where generic-only practice falls furthest behind on the highest-burden conditions.
- **Formulary Simulator** — the **Allow biosimilars** and **Exclude shortaged** toggles recompute `C_system` live, with the per-organ-system delta.

## Tests

`npm test` runs vitest across the schema validators, the `G(d)` generic-availability engine (all three §4 failure modes), the gap metric `R`, confidence `C_cell`, the fail-closed writer, the C_system engine, the staleness scheduler, and the DoD audit.
