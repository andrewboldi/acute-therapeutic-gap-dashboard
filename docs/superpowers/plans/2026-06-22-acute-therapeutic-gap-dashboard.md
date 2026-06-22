# Acute Therapeutic Gap Dashboard — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a clinical-intelligence dashboard that renders, for acute non-lifestyle-modifiable conditions, the frontier standard-of-care vs the best generic-only regimen with a quantified, citation-backed efficacy gap — using only real, cross-verified data.

**Architecture:** A re-runnable Node/TS **pipeline** executes the README §8 eight-step build (connectors → engines → validated TCR JSON + immutable evidence log). A Vite+React+TS **app** reads that JSON read-only and renders four views, owning exactly one live computation (`C_system` under the biosimilar toggle). Shared TypeScript types prevent schema drift.

**Tech Stack:** TypeScript everywhere; `tsx` (run pipeline), `vitest` (tests), `zod` (runtime schema validation); Vite + React 18 + Tailwind; `@tanstack/react-table` + `@tanstack/react-virtual` (grid); D3-scale + hand-rolled SVG (Gap Landscape). Connectors: openFDA REST, FDA Orange/Purple Book file downloads, `paperclip` CLI (literature/labels/trials + repo verification).

## Global Constraints

- **Geography:** United States jurisdiction for all patent/generic claims (Orange Book, Purple Book). [README A0.5]
- **No naked cells:** no data field is written without ≥1 structured `EvidenceRef`; every cell carries a confidence score and `last_verified`. [Axiom 4]
- **Two-column truth:** every record carries exactly `frontier_soc` and `generic_best` plus a gap; never collapse them. [Axiom 1]
- **Tier-0 barred from SoC:** a preprint/phase-1-2/abstract (authority_tier 0) populating a `frontier_soc` cell is a hard error (throw in code), not a convention. [Axiom 2, §8]
- **Generic = available, not merely off-patent:** `G(d)=1` requires `t_now > t_cliff` AND `N_gen ≥ 1` AND `¬shortage`. [Axiom 3, §4]
- **No guessing:** any patent/generic fact not traceable to Orange/Purple Book/FDA → `UNVERIFIABLE`, never inferred. [A0.2]
- **Real data only:** zero synthetic/illustrative values. Unbuilt nodes render as visible `UNVERIFIABLE`, never omitted silently. [Decision D1/D5]
- **Numerics monospace, tabular figures** in the UI; instrument-panel palette; gap scale is the only saturated color. [§10.3]
- **Stratify before comparing:** comparison happens at `(disease × line × biomarker × stage × population)`. [Axiom 5]
- **Frequent commits, TDD for engines, DRY, YAGNI.**

---

## File Structure

```
packages/shared/src/
  types.ts          # §3 data model as TS types (imported by pipeline AND app)
  tiers.ts          # authority-tier table + classifier (§5.2)
pipeline/src/
  schema/validate.ts        # zod validators + fail-closed TCR writer
  connectors/cache.ts       # fetch-with-retry → UNVERIFIABLE, on-disk cache
  connectors/orangeBook.ts  # EOBZIP download/parse → t_cliff (small molecule)
  connectors/purpleBook.ts  # Purple Book → biologic/biosimilar exclusivity
  connectors/openFda.ts     # drugsfda/ndc → N_gen ; shortages → S
  connectors/paperclip.ts   # search/map + repo add/commit verification wrapper
  engines/genericAvailability.ts  # G(d) (§4)
  engines/socExtractor.ts         # guideline→regimen→label→RCT + tier guard (§5)
  engines/gap.ts                  # R, gap_class, CI, 3 evidence paths (§6)
  engines/confidence.ts           # C_cell = T·A·R_ec (§9)
  ontology/acute.ts         # acute DiseaseNodes + strata + incl/excl criteria
  ontology/burden.ts        # DALY tagging, w_i, burden-ordered queue (§7)
  evidenceLog.ts            # append-only provenance log
  run.ts                    # eight-step orchestrator over the queue
data/                       # pipeline output (committed): ontology.json, tcrs/*.json, evidence-log.ndjson, coverage.json
app/src/
  lib/types.ts -> re-export packages/shared
  lib/selectors.ts          # grid rows, filters
  lib/cSystem.ts            # live C_system under toggle (§7)
  components/{GapSpectrumBar,ConfidenceChip,StateBadge,ProvenancePopover,RegimenCard}.tsx
  views/{MasterGrid,DeepDive,GapLandscape,FormularySimulator}.tsx
  styles/tokens.css         # §10.3 design tokens
  App.tsx
```

Files that change together live together; each file has one responsibility.

---

## Phase 1 — Schema & Ontology

### Task 1: Monorepo scaffold + test harness

**Files:**
- Create: `package.json` (workspaces), `tsconfig.base.json`, `packages/shared/package.json`, `pipeline/package.json`, `vitest.config.ts`, `.gitignore`
- Test: `packages/shared/src/sanity.test.ts`

**Interfaces:**
- Produces: working `npm test` (vitest), `npm run pipeline` (tsx pipeline/src/run.ts), npm workspaces `shared`/`pipeline`/`app`.

- [ ] **Step 1: Write failing test** — `packages/shared/src/sanity.test.ts`:
```ts
import { expect, test } from "vitest";
test("harness runs", () => { expect(1 + 1).toBe(2); });
```
- [ ] **Step 2: Scaffold.** Root `package.json`:
```json
{
  "name": "acute-gap-dashboard",
  "private": true,
  "workspaces": ["packages/shared", "pipeline", "app"],
  "scripts": {
    "test": "vitest run",
    "pipeline": "tsx pipeline/src/run.ts",
    "dev": "npm -w app run dev"
  },
  "devDependencies": { "tsx": "^4.19.0", "typescript": "^5.6.0", "vitest": "^2.1.0", "zod": "^3.23.0" }
}
```
`.gitignore`: `node_modules/`, `data/cache/`, `app/dist/`, `*.log`. `tsconfig.base.json`: strict, `"target":"ES2022"`, `"module":"ESNext"`, `"moduleResolution":"Bundler"`, paths `@shared/*` → `packages/shared/src/*`.
- [ ] **Step 3:** `npm install`.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: monorepo scaffold + vitest harness`.

### Task 2: §3 data model as types + zod validators

**Files:**
- Create: `packages/shared/src/types.ts`, `pipeline/src/schema/validate.ts`
- Test: `pipeline/src/schema/validate.test.ts`

**Interfaces:**
- Produces: TS types `DiseaseNode, Stratum, TherapeuticComparisonRecord (TCR), Regimen, DrugComponent, PatentStatus, GenericStatus, EvidenceRef, GapMetrics, CellState`; zod schemas mirroring them; `validateTCR(obj): TCR` (throws on invalid); `CellState = "verified"|"review"|"provisional"|"unverifiable"`.

- [ ] **Step 1: Write failing tests** — `validate.test.ts`:
```ts
import { expect, test } from "vitest";
import { validateTCR, makeEvidenceRef } from "./validate";
const guidelineRef = makeEvidenceRef({ source_type: "guideline", authority_tier: 1, citation: "AHA/ASA 2019", url: "u", retrieved: "2026-06-22", corpus_tag: "pmc" });

test("rejects a naked frontier cell (no EvidenceRef)", () => {
  expect(() => validateTCR(tcrFixture({ frontierEvidence: [] }))).toThrow(/EvidenceRef/);
});
test("rejects a preprint in frontier_soc (tier 0 barred)", () => {
  const preprint = makeEvidenceRef({ source_type: "preprint", authority_tier: 0, citation: "medRxiv", url: "u", retrieved: "2026-06-22", corpus_tag: "medrxiv" });
  expect(() => validateTCR(tcrFixture({ frontierEvidence: [preprint] }))).toThrow(/tier-0|preprint|SoC/i);
});
test("accepts a well-formed TCR and defaults missing confidence to null-guard", () => {
  const tcr = validateTCR(tcrFixture({ frontierEvidence: [guidelineRef] }));
  expect(tcr.frontier_soc.evidence.length).toBeGreaterThan(0);
  expect(tcr.last_verified).toMatch(/^\d{4}-\d{2}-\d{2}/);
});
```
(Helper `tcrFixture` defined in the test file building a minimal valid TCR with overridable evidence.)
- [ ] **Step 2: Run** → FAIL (module missing).
- [ ] **Step 3: Implement** `types.ts` (faithful to README §3 — every field), then `validate.ts`:
```ts
import { z } from "zod";
export const EvidenceRefZ = z.object({
  source_type: z.enum(["guideline","fda_label","systematic_review","rct","observational","preprint"]),
  authority_tier: z.number().int().min(0).max(5),
  citation: z.string().min(1), doi_pmid: z.string().optional(), url: z.string().min(1),
  retrieved: z.string().regex(/^\d{4}-\d{2}-\d{2}/), corpus_tag: z.string(),
  verification: z.object({ method: z.string(), concurring_sources: z.number(), conflicting_sources: z.number(), status: z.enum(["concur","conflict","single"]) }).optional()
});
export const RegimenZ = z.object({ /* drugs, mechanism_class, efficacy, safety, cost, evidence:[EvidenceRefZ].min(1) ... */ });
export const TCRZ = z.object({ disease_id: z.string(), stratum: z.object({...}), frontier_soc: RegimenZ, generic_best: RegimenZ.nullable(), emerging: z.array(RegimenZ), gap: GapMetricsZ.nullable(), guideline_anchor: z.array(EvidenceRefZ), confidence: z.number().nullable(), last_verified: z.string(), state: z.enum(["verified","review","provisional","unverifiable"]) });

export function validateTCR(obj: unknown) {
  const tcr = TCRZ.parse(obj);
  if (tcr.frontier_soc.evidence.length === 0) throw new Error("naked cell: frontier_soc has no EvidenceRef (Axiom 4)");
  if (tcr.frontier_soc.evidence.some(e => e.authority_tier === 0)) throw new Error("tier-0 preprint barred from frontier_soc SoC cell (Axiom 2)");
  return tcr;
}
export const makeEvidenceRef = (e: z.input<typeof EvidenceRefZ>) => EvidenceRefZ.parse(e);
```
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: TCR schema + fail-closed validators (Axioms 1,2,4)`.

### Task 3: Authority-tier table + classifier (§5.2)

**Files:** Create `packages/shared/src/tiers.ts`; Test `packages/shared/src/tiers.test.ts`

**Interfaces:** Produces `TIER_WEIGHTS: Record<1|2|3|4|5, number>` = `{1:1.0,2:0.9,3:0.75,4:0.6,5:0.4}`; `classifySource(meta): {tier, weight}` mapping guideline→1, fda_label→2, rct→3, systematic_review→4, observational→5, preprint→0(weight 0); `isSoCEligible(tier): boolean` = `tier>=1 && tier<=2 ? true : tier in 3..5 ? "provisional" : false`.

- [ ] **Step 1:** Tests: tier-1 weight 1.0; preprint → tier 0 weight 0 not SoC-eligible; rct-only → provisional.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement table + `classifySource` + `socEligibility(tier): "ok"|"provisional"|"barred"`. **Step 4:** PASS. **Step 5:** Commit `feat: authority tier classifier (§5.2)`.

### Task 4: Acute ontology + inclusion/exclusion criteria

**Files:** Create `pipeline/src/ontology/acute.ts`; Test `pipeline/src/ontology/acute.test.ts`

**Interfaces:** Produces `ACUTE_NODES: DiseaseNode[]` (the §3.3 seed, each with `id`, `name`, `system`, `type`, `strata[]`, and `inclusion: {acute, drug_is_frontier, not_lifestyle_substitutable}`); `EXCLUDED: {id,name,reason}[]` (early T2DM, uncomplicated HTN, hyperlipidemia) with reason "frontier is lifestyle, not a molecule"; `assertInScope(node): void` throws if any inclusion criterion false.

- [ ] **Step 1:** Tests: every ACUTE_NODE passes `assertInScope`; EXCLUDED contains early-T2DM with lifestyle reason; anaphylaxis node has ≥1 stratum.
- [ ] **Step 2:** FAIL. **Step 3:** Encode the 16 candidate nodes + strata from spec §3.3 + EXCLUDED list + `assertInScope`. **Step 4:** PASS. **Step 5:** Commit `feat: acute ontology w/ lifestyle-exclusion criterion (Decision D2)`.

### Task 5: Burden tagging + burden-ordered queue (§7)

**Files:** Create `pipeline/src/ontology/burden.ts`; Test `pipeline/src/ontology/burden.test.ts`

**Interfaces:** Produces `attachBurden(nodes, dalyTable): DiseaseNode[]` (sets `burden.dalys` + a `burden_evidence: EvidenceRef`); `computeWeights(nodes): Map<id, w_i>` with `w_i = D_i/ΣD_j`, `Σw_i=1`, nodes with null DALYs → weight 0 + `burden_unverified` flag sorted last; `burdenQueue(nodes): DiseaseNode[]` descending.

- [ ] **Step 1:** Tests: weights sum to 1 (±1e-9); null-DALY node weight 0 and sorts last; queue is descending by w_i.
- [ ] **Step 2:** FAIL. **Step 3:** Implement; DALY table is a typed const seeded with **cited** GBD/published figures (filled in P4-research, structurally null-safe now). **Step 4:** PASS. **Step 5:** Commit `feat: burden weights + ordered queue (§7)`.

---

## Phase 2 — Determination Engines

### Task 6: Connector cache + fetch-with-retry → UNVERIFIABLE

**Files:** Create `pipeline/src/connectors/cache.ts`; Test `pipeline/src/connectors/cache.test.ts`

**Interfaces:** Produces `fetchJson(url, opts?): Promise<{ok:true,data}|{ok:false,reason}>` (3 retries, backoff, 20s timeout; never throws — failure returns `{ok:false}` so callers flag `UNVERIFIABLE`); `cached(key, ttlDays, fn)` reads/writes `data/cache/<key>.json`; `Unverifiable` sentinel.

- [ ] **Step 1:** Tests (mock `fetch`): success returns `{ok:true}`; persistent failure returns `{ok:false,reason}` not throw; second `cached()` call within ttl does not call fn.
- [ ] **Step 2:** FAIL. **Step 3:** Implement with `globalThis.fetch`, `AbortSignal.timeout`, fs cache. **Step 4:** PASS. **Step 5:** Commit `feat: resilient connector cache (D4 try-live-flag-on-failure)`.

### Task 7: Orange Book connector → t_cliff (small molecule)

**Files:** Create `pipeline/src/connectors/orangeBook.ts`; Test `pipeline/src/connectors/orangeBook.test.ts`; Fixture `pipeline/src/connectors/__fixtures__/ob-sample.txt`

**Interfaces:** Produces `loadOrangeBook(): Promise<OrangeBook>` (downloads `EOBZIP_*.zip` via openFDA-adjacent URL, unzips `products.txt`/`patent.txt`/`exclusivity.txt`, caches 30d); `tCliff(ingredient): {date, blockers:[{type,no,expiry,use_code}], source} | Unverifiable` where `date = max expiry over ALL listed patents+exclusivities` (README §4 — max, not min, encodes thickets).

- [ ] **Step 1:** Write fixture: 3 patent rows for one ingredient with expiries 2027, 2031, 2029. Test: `tCliff` returns 2031 (the max); unknown ingredient → Unverifiable; blockers length 3.
- [ ] **Step 2:** FAIL. **Step 3:** Implement parser (`~`-delimited Orange Book format) + max-expiry reducer. **Step 4:** PASS. **Step 5:** Commit `feat: Orange Book t_cliff = max blocker expiry (§4)`.

### Task 8: openFDA connector → N_gen and S

**Files:** Create `pipeline/src/connectors/openFda.ts`; Test (mocked) `pipeline/src/connectors/openFda.test.ts`

**Interfaces:** Produces `countMarketedGenerics(ingredient): Promise<{n:number, ndas:string[], source}|Unverifiable>` (drugsfda ANDAs cross-checked vs NDC marketed-status); `inShortage(ingredient): Promise<{shortage:boolean, source}|Unverifiable>` (openFDA `/drug/shortages`). Each returns provenance.

- [ ] **Step 1:** Tests with mocked `fetchJson`: ANDA list of 3 marketed → n=3; shortage record present → `shortage:true`; fetch `{ok:false}` → Unverifiable.
- [ ] **Step 2:** FAIL. **Step 3:** Implement query builders (`search=openfda.generic_name:"x"`), marketed filter. **Step 4:** PASS. **Step 5:** Commit `feat: openFDA N_gen + shortage connectors (§4)`.

### Task 9: Purple Book connector (biologics/biosimilars)

**Files:** Create `pipeline/src/connectors/purpleBook.ts`; Test `pipeline/src/connectors/purpleBook.test.ts`; Fixture CSV.

**Interfaces:** Produces `biologicStatus(name): Promise<{ref_product, exclusivity_expiry, biosimilars_marketed:number, source}|Unverifiable>`.

- [ ] **Step 1:** Fixture CSV with a reference biologic + 2 biosimilars. Test: returns biosimilars_marketed=2, exclusivity_expiry parsed; unknown → Unverifiable. **Step 2:** FAIL. **Step 3:** Implement CSV fetch+parse (resolve current Purple Book URL at runtime; on 302 follow). **Step 4:** PASS. **Step 5:** Commit `feat: Purple Book biologic/biosimilar connector`.

### Task 10: `G(d)` generic-availability engine (§4)

**Files:** Create `pipeline/src/engines/genericAvailability.ts`; Test `pipeline/src/engines/genericAvailability.test.ts`

**Interfaces:**
- Consumes: `tCliff`, `countMarketedGenerics`, `inShortage`, `biologicStatus`, `Unverifiable`.
- Produces: `G(drug, opts:{treatBiosimilarsAsGeneric:boolean, now:Date}): Promise<{available:boolean|null, terms:{tCliffPassed, hasMarketed, notShortage}, status:GenericStatus, evidence:EvidenceRef[], cell_state}>`. Any term Unverifiable → `available:null, cell_state:"unverifiable"`.

- [ ] **Step 1: Write failing tests** — encode README §4's three rejected failure modes:
```ts
test("rejects expired-patent-but-no-generic-launched", async () => {
  const r = await G(drug({ tCliff: "2010-01-01", nGen: 0, shortage: false }), opts);
  expect(r.available).toBe(false); expect(r.terms.hasMarketed).toBe(false);
});
test("rejects generic-approved-but-in-shortage", async () => {
  const r = await G(drug({ tCliff: "2010-01-01", nGen: 3, shortage: true }), opts);
  expect(r.available).toBe(false); expect(r.terms.notShortage).toBe(false);
});
test("rejects still-on-patent", async () => {
  const r = await G(drug({ tCliff: "2031-01-01", nGen: 0, shortage: false }), { ...opts, now: new Date("2026-06-22") });
  expect(r.available).toBe(false); expect(r.terms.tCliffPassed).toBe(false);
});
test("accepts old, marketed, non-shortage generic", async () => {
  const r = await G(drug({ tCliff: "2005-01-01", nGen: 8, shortage: false }), opts);
  expect(r.available).toBe(true);
});
test("biosimilar-only biologic: fails strict, passes when toggle on", async () => {
  const bio = drug({ modality: "biologic", biosimilarsMarketed: 2, exclusivityExpiry: "2020-01-01" });
  expect((await G(bio, { ...opts, treatBiosimilarsAsGeneric: false })).available).toBe(false);
  expect((await G(bio, { ...opts, treatBiosimilarsAsGeneric: true })).available).toBe(true);
});
test("unverifiable t_cliff propagates", async () => {
  const r = await G(drug({ tCliff: "UNVERIFIABLE" }), opts);
  expect(r.available).toBeNull(); expect(r.cell_state).toBe("unverifiable");
});
```
- [ ] **Step 2:** FAIL. **Step 3:** Implement the indicator product with biologic branch + Unverifiable propagation + provenance assembly. **Step 4:** PASS (6 tests). **Step 5:** Commit `feat: G(d) generic-availability engine, 3 failure modes + biosimilar toggle (§4)`.

### Task 11: paperclip wrapper (search/map + repo verification)

**Files:** Create `pipeline/src/connectors/paperclip.ts`; Test `pipeline/src/connectors/paperclip.test.ts`

**Interfaces:** Produces `pcSearch(source, query, n): Promise<Paper[]>`; `pcMap(searchId, q): Promise<Record<id,answer>>`; `verifyClaims(repo, claims:{id,claim}[]): Promise<{id,claim,ok:boolean}[]>` (wraps `repo init`→`add`→`commit`→parse `[OK]/[X]`). Shells out via `execFile`. Each `Paper` carries `{id, title, authors, year, doi_pmid, source, corpus_tag}` for `EvidenceRef`.

- [ ] **Step 1:** Tests mock `execFile`: `pcSearch` parses the CLI table into Paper[]; `verifyClaims` maps `[OK]`→ok:true, `[X]`→ok:false.
- [ ] **Step 2:** FAIL. **Step 3:** Implement parse of `paperclip` stdout (search rows, repo status lines). **Step 4:** PASS. **Step 5:** Commit `feat: paperclip wrapper + Axiom-7 claim verification`.

### Task 12: SoC extractor + tier guard (§5)

**Files:** Create `pipeline/src/engines/socExtractor.ts`; Test `pipeline/src/engines/socExtractor.test.ts`

**Interfaces:**
- Consumes: `pcSearch`, `pcMap`, `classifySource`, `socEligibility`.
- Produces: `extractSoC(stratum, evidence:Paper[]): {regimen, cell_state, anchors:EvidenceRef[]}`; **throws** if any evidence classified tier-0 is passed as a SoC source; returns `cell_state:"provisional"` if best tier is 3–5; `"verified"` if ≥1 tier-1/2.

- [ ] **Step 1:** Tests: tier-0 paper as SoC source → throws; only-RCT evidence → `provisional`; guideline+label → `verified`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement with `socEligibility` gate before assembling the regimen. **Step 4:** PASS. **Step 5:** Commit `feat: SoC extractor + hard tier-0 guard (§5, Axiom 2)`.

---

## Phase 3 — Gap & Evidence

### Task 13: Gap metric `R` + gap_class + 3 evidence paths (§6)

**Files:** Create `pipeline/src/engines/gap.ts`; Test `pipeline/src/engines/gap.test.ts`

**Interfaces:** Produces `computeR(input): GapMetrics` where input carries `E_gen, E_front` (signed, vs common `c_0`), `endpoint`, and `evidence_quality: "head_to_head"|"network_meta"|"indirect_cross_trial"`; returns `{efficacy_retention | range, gap_class, evidence_quality, uncertainty, endpoint_compared}`. `gapClass(R)`: ≥0.90 NEGLIGIBLE; 0.70–0.90 MODERATE; 0.40–0.70 SUBSTANTIAL; <0.40 TRANSFORMATIVE. Non-head-to-head → `R` is a `[lo,hi]` range + widened CI; indirect adds a confidence penalty.

- [ ] **Step 1: Failing tests:**
```ts
test("head-to-head R and class", () => {
  const g = computeR({ E_gen: 0.27, E_front: 0.30, evidence_quality: "head_to_head", endpoint: "RRR mortality" });
  expect(g.efficacy_retention).toBeCloseTo(0.90, 2); expect(g.gap_class).toBe("NEGLIGIBLE");
});
test("frontier == generic → R=1 NEGLIGIBLE (anaphylaxis shape)", () => {
  expect(computeR({ E_gen: 1, E_front: 1, evidence_quality: "head_to_head", endpoint: "survival" }).gap_class).toBe("NEGLIGIBLE");
});
test("substantial gap", () => {
  expect(computeR({ E_gen: 0.2, E_front: 0.5, evidence_quality: "network_meta", endpoint: "ORR" }).gap_class).toBe("SUBSTANTIAL");
});
test("indirect renders a range not a point", () => {
  const g = computeR({ E_gen: 0.4, E_front: 0.6, evidence_quality: "indirect_cross_trial", endpoint: "PFS" });
  expect(Array.isArray(g.efficacy_retention)).toBe(true);
});
```
- [ ] **Step 2:** FAIL. **Step 3:** Implement ratio, binning, range/penalty per path (A6.1–A6.4). **Step 4:** PASS. **Step 5:** Commit `feat: gap metric R + ordinal class + 3 evidence paths (§6)`.

### Task 14: Confidence `C_cell = T·A·R_ec` (§9)

**Files:** Create `pipeline/src/engines/confidence.ts`; Test `pipeline/src/engines/confidence.test.ts`

**Interfaces:** Produces `cConfidence({tier_weight, n_concur, n_sources, source_age_years, lambda}): number` = `T·(n_concur/n_sources)·e^(−λ·τ)`; `DECAY = {oncology:0.35, antimicrobial:0.3, stable_emergency:0.1}`.

- [ ] **Step 1:** Tests: full concurrence + tier1 + age0 → 1.0; half-concurrence halves it; older source lowers via decay (monotonic).
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5:** Commit `feat: per-cell confidence C_cell (§9)`.

### Task 15: Fail-closed TCR writer + evidence log

**Files:** Create `pipeline/src/evidenceLog.ts`, extend `pipeline/src/schema/validate.ts` with `writeTCR`; Test `pipeline/src/schema/writeTcr.test.ts`

**Interfaces:** Produces `writeTCR(tcr, log): void` — runs `validateTCR`, then enforces the §9 invariants and **sets `state`**: SoC w/o tier-1/2 → `provisional`; any patent/generic Unverifiable → `unverifiable`; verification conflict → `review`; stale `last_verified` → re-queue flag. Appends every source to `evidence-log.ndjson` (append-only). `auditCoverage(nodes, tcrs): Coverage` for `data/coverage.json`.

- [ ] **Step 1:** Tests: review conflict blocks `verified`; unverifiable patent forces `unverifiable`; provisional when only tier-3; evidence log line appended per write.
- [ ] **Step 2:** FAIL. **Step 3:** Implement state machine + append log. **Step 4:** PASS. **Step 5:** Commit `feat: fail-closed TCR writer + immutable evidence log (§9)`.

---

## Phase 4 — Pipeline Run (real verified data)

### Task 16: Eight-step orchestrator for one stratum

**Files:** Create `pipeline/src/run.ts`, `pipeline/src/buildStratum.ts`; Test `pipeline/src/buildStratum.test.ts`

**Interfaces:** Produces `buildStratum(node, stratum, opts): Promise<TCR>` chaining README §8 steps 1–8: resolve → frontier extraction → patent/regulatory `G` for candidate generic space → generic-best optimization → gap `R` → emerging scan → adversarial verify → confidence + stamp. `run.ts` iterates `burdenQueue` and writes via `writeTCR`. Mockable connectors injected.

- [ ] **Step 1:** Test with **all connectors mocked** for one synthetic stratum: produces a schema-valid TCR with both columns, a gap, and `state` set. (This is the only place fixtures are allowed — they are test doubles, not displayed data.)
- [ ] **Step 2:** FAIL. **Step 3:** Implement the chain + generic-best optimizer (max `R` s.t. all components `G=1`). **Step 4:** PASS. **Step 5:** Commit `feat: eight-step stratum orchestrator (§8)`.

### Task 17–N: Verified data build per acute stratum (RESEARCH — parallelizable)

> These are **research tasks**, not code TDD. Each is dispatched to a subagent that uses the *live* connectors and returns a validated TCR JSON written to `data/tcrs/<id>.json`. The "test" is: `validateTCR` passes, every critical claim has a paperclip `[OK]` or a structured FDA provenance, conflicts are flagged `review`, and unreachable facts are `unverifiable` (never guessed). One task per stratum from spec §3.3, in burden order.

**Per-stratum procedure (the subagent's checklist):**
- [ ] Resolve DiseaseNode + cited DALYs (paperclip GBD/published) → `burden_evidence`.
- [ ] Frontier: retrieve controlling guideline (paperclip PMC/FDA) → preferred regimen for this exact stratum; confirm FDA approval (label); anchor landmark RCT. Tier-classify every passage; **tier-0 may not enter SoC.**
- [ ] For every candidate generic-space drug: compute `G(d)` from Orange/Purple/openFDA. Never infer from prose.
- [ ] Generic-best: optimize max `R` subject to `G=1`.
- [ ] Gap: compute `R`, CI, evidence_quality, gap_class (prefer head-to-head).
- [ ] Emerging: paperclip biorxiv/medrxiv + trials → labeled NON-SoC.
- [ ] Adversarial verify (Axiom 7): re-source frontier drug, generic drug, each `t_cliff` against a 2nd source; record agreement; conflict → `review`.
- [ ] Confidence + stamp; `writeTCR`.
- [ ] **Gate:** `validateTCR` passes AND no naked cell AND no tier-0 in SoC AND coverage row recorded.

**Commit** after each stratum: `data: verified TCR for <condition>`.

### Task N+1: C_system aggregation + coverage report

**Files:** Create `pipeline/src/aggregate.ts`; Test `pipeline/src/aggregate.test.ts`

**Interfaces:** Produces `cSystem(tcrs, weights, opts): {value, perSystem}` = `Σ w_i·R_i⋆` over populated diseases; `coverage(nodes, tcrs): {built, unverifiable, total, byState}` → `data/coverage.json`.

- [ ] **Step 1:** Tests: known weights+R reproduce hand-computed `C_system`; coverage counts states. **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5:** Commit `feat: C_system rollup + coverage audit (§7)`.

---

## Phase 5 — Frontend

### Task N+2: App scaffold + design tokens (§10.3)

**Files:** Create `app/` (Vite React-TS), `app/src/styles/tokens.css`, `app/tailwind.config.ts`, `app/src/lib/types.ts` (re-export shared), data import. Test: `app/src/lib/cSystem.test.ts` later.

**Interfaces:** Produces running `npm run dev`; tokens `--ink:#0B0E14 --panel:#141A24 --line:#26303E --text:#D7E0EA --gap-low:#3FB68B --gap-mid:#E0B341 --gap-high:#D9534F`; mono numerics utility class `.num{font-variant-numeric:tabular-nums; font-family:<mono>}`.

- [ ] Scaffold Vite, install `@tanstack/react-table @tanstack/react-virtual d3-scale clsx`, wire Tailwind with tokens, import `data/*.json`. Acceptance: dev server renders a shell reading real `coverage.json`. Commit `feat: app scaffold + clinical design tokens (§10.3)`.

### Task N+3: `gapColor` + `C_system` live compute (toggle-aware)

**Files:** Create `app/src/lib/cSystem.ts`, `app/src/lib/gapColor.ts`; Test `app/src/lib/cSystem.test.ts`

**Interfaces:** Produces `recomputeCSystem(tcrs, weights, {treatBiosimilarsAsGeneric, excludeShortaged}): {value, perSystem}` — re-evaluates generic-best eligibility under the toggle from stored per-drug `G` terms (no refetch); `gapColor(R)` diverging scale low→mid→high.

- [ ] **Step 1:** Tests: toggling biosimilars-on raises `C_system` when a biologic-only generic-best exists; gapColor(0.95)→low, (0.5)→high. **Step 2:** FAIL. **Step 3:** Implement pure functions. **Step 4:** PASS. **Step 5:** Commit `feat: live C_system under biosimilar toggle (§7,§10)`.

### Task N+4: Provenance primitives — ConfidenceChip, StateBadge, ProvenancePopover

**Files:** Create the three components; Test `app/src/components/ProvenancePopover.test.tsx` (render).

**Interfaces:** `ConfidenceChip({c})`; `StateBadge({state})` → `Verified ✓ / Review ⚠ / Provisional ◑ / Unverifiable ∅`; `ProvenancePopover({evidence})` lists source_type, tier, retrieved, link — **every value reaches its EvidenceRef in ≤2 clicks (P7).**

- [ ] Render test: popover shows a tier + link for a given EvidenceRef; StateBadge maps each state to glyph + aria-label. Commit `feat: provenance UX primitives (§10.2, P7)`.

### Task N+5: Master Grid + Gap Spectrum Bar (signature element)

**Files:** Create `app/src/views/MasterGrid.tsx`, `app/src/components/GapSpectrumBar.tsx`; Test `app/src/components/GapSpectrumBar.test.tsx`

**Interfaces:** `GapSpectrumBar({R, gap_class})` — horizontal bar, frontier anchored right, generic-best positioned by `R`, fill via `gapColor`; the Master Grid reads as a field of retention bars. Grid virtualized (`@tanstack/react-virtual`), columns Frontier·Generic-Best·Gap class·R·Confidence·Verified, sort/filter by system/gap/modality/availability/confidence; collapsible by organ system; rows expand to strata; **unbuilt nodes shown as `Unverifiable` rows, never hidden.**

- [ ] **Step 1:** Test GapSpectrumBar: `R=0.9`→ generic marker at 90% with low color; `R=0.3`→30% high color; missing R → renders an "unverifiable" track. **Step 2:** FAIL. **Step 3:** Implement bar (SVG) then grid. **Step 4:** PASS + visual check. **Step 5:** Commit `feat: Master Grid + gap spectrum bars (§10.1)`.

### Task N+6: Disease Deep-Dive

**Files:** Create `app/src/views/DeepDive.tsx`, `app/src/components/RegimenCard.tsx`

**Interfaces:** Row-click → side-by-side `RegimenCard` (frontier left / generic right): drugs, mechanism_class, efficacy w/ CI + named endpoint `Y`, computed `R` + evidence-quality tag, per-drug patent cliff dates, full linked citation list; partitioned **Emerging** band beneath, styled unproven. All values popover-traceable.

- [ ] Implement; acceptance: a built stratum shows both regimens, the gap, every patent cliff date with its Orange/Purple Book source, and the emerging band visually distinct. Commit `feat: deep-dive side-by-side regimen cards + emerging band (§10.1)`.

### Task N+7: Gap Landscape (the hero)

**Files:** Create `app/src/views/GapLandscape.tsx`; Test `app/src/views/gapLandscape.scale.test.ts`

**Interfaces:** Scatter on `x = w_i` (burden) × `y = 1−R` (gap), point size = mortality, color = gap_class; upper-right quadrant emphasized ("where generic-only kills"). D3-scale for axes, hand-rolled SVG points, hover → disease + values, click → Deep-Dive. Only populated diseases plotted; coverage caption states how many.

- [ ] **Step 1:** Test scales: domain/range mapping for a known point lands in upper-right when burden high + R low. **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS + visual. **Step 5:** Commit `feat: Gap Landscape quadrant (§10.1 hero)`.

### Task N+8: Formulary Simulator

**Files:** Create `app/src/views/FormularySimulator.tsx`

**Interfaces:** `treat_biosimilars_as_generic` toggle + "exclude shortaged" toggle → calls `recomputeCSystem` live; shows `C_system`, a delta readout (points recovered by biosimilar access) and *which systems* move. Controls named by what the clinician controls ("Allow biosimilars," "Exclude shortaged").

- [ ] Implement; acceptance: toggling biosimilars updates `C_system` and the per-system delta without reload. Commit `feat: Formulary Simulator + live C_system delta (§10.1, P6)`.

---

## Phase 6 — Hardening

### Task N+9: Staleness / re-verification scheduler

**Files:** Create `pipeline/src/reverify.ts`; Test `pipeline/src/reverify.test.ts`

**Interfaces:** `staleSet(tcrs, now, intervals): TCR[]` — flags `last_verified` older than the domain interval `STALE` and emits a re-queue list; `intervals = {oncology:365, antimicrobial:365, stable_emergency:1095}` days.

- [ ] **Step 1:** Tests: a 2-year-old oncology TCR is stale; a 1-year-old stable-emergency TCR is not. **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5:** Commit `feat: staleness re-verification scheduler (§6 hardening)`.

### Task N+10: Coverage audit surface + a11y/mobile floor

**Files:** Modify views; Create `app/src/components/CoverageBanner.tsx`; Test a11y smoke.

**Interfaces:** `CoverageBanner` states "N of M acute nodes verified; rest Unverifiable" from `coverage.json`. Quality floor: responsive/mobile, visible keyboard focus rings, `prefers-reduced-motion` respected, dense tables legible, all interactive elements keyboard-reachable with aria-labels.

- [ ] Implement; acceptance: keyboard-only nav reaches grid→deep-dive→landscape→simulator; reduced-motion disables transitions; mobile layout legible. Commit `feat: coverage banner + a11y/mobile floor (§10.3, P6)`.

### Task N+11: Final coverage audit vs §13

**Files:** Create `pipeline/src/audit.ts` (asserts P2–P7 over built data); Test.

**Interfaces:** `auditDoD(tcrs): {p2..p7: boolean, violations:[]}` — P2 no tier-0 in any SoC; P3 every generic_best component has G provenance; P4 every TCR has R+tag+CI+C_cell; P5 every unverifiable visibly flagged; P7 every value→EvidenceRef. CI-style assertion.

- [ ] **Step 1:** Test: a TCR violating P2 is caught. **Step 2:** FAIL. **Step 3:** Implement audit. **Step 4:** Run over real `data/` → report. **Step 5:** Commit `feat: definition-of-done audit (§13 P2–P7)`.

---

## Self-Review (run after writing)

- **Spec coverage:** §3 model→T2; §4 G(d)→T7,8,9,10; §5 SoC+tiers→T3,12; §6 R→T13; §7 burden/C_system→T5,N+1,N+3; §8 pipeline→T16,17; §9 confidence+invariants→T14,15; §10 four views+provenance→N+2..N+8; §13 DoD→N+11. Axioms 1,2,4 enforced in T2/T15; Axiom 3 in T10; Axiom 5 in ontology strata; Axiom 6 in T5 queue; Axiom 7 in T11/T17. No uncovered section.
- **Placeholders:** engine/schema tasks carry full code + real tests; connector/UI tasks carry exact interfaces, key code, and acceptance gates (chosen altitude, stated up front). The only fixtures are test doubles (T16) — never displayed.
- **Type consistency:** `validateTCR`, `G`, `computeR`, `cConfidence`, `writeTCR`, `recomputeCSystem`, `gapColor`, `GapSpectrumBar` names consistent across producer/consumer blocks.
```
