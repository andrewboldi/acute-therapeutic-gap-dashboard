# BUILD SPEC — Therapeutic Gap Dashboard ("Frontier vs Generic")

**North Star (one sentence):** For every core disease and symptom, render — side by side, with citation-backed provenance and a quantified efficacy delta — the treatment a top hospital gives *today* versus the best treatment assemblable from *only* molecules with a marketed generic, so the user can see exactly where, and how much, generic-only practice falls behind the frontier.

This document is the operating manual for the building agent. Follow it literally. It is written as a proof: assumptions are declared, axioms constrain everything downstream, algorithms are specified with defined variables, and a definition-of-done states the proof obligations.

---

## §0 — Declared Assumptions (call-outs, not hidden)

- **A0.1** The agent has a literature-retrieval tool, hereafter `paperclip`, with contract: `paperclip(query, corpus[]) → ranked passages {text, title, authors, year, doi/pmid, venue, corpus_tag}`. Corpora include PubMed, bioRxiv, medRxiv, Cochrane. `paperclip` returns *literature*; it does **not** return regulatory or patent state.
- **A0.2** Literature alone cannot determine generic availability or standard of care. The agent therefore **also** has structured-data connectors (§5, §4). If a connector is missing, the agent flags the affected cell as `UNVERIFIABLE` rather than guessing. **Guessing a drug approval, patent date, or generic status is a fatal error.**
- **A0.3** "Today's treatment" means *current, approved, guideline-endorsed routine care* — not the newest preprint. Preprints describe the research frontier, not the clinical frontier. This distinction is load-bearing (Axiom 2).
- **A0.4** Scope ("every core disease") is bounded by a burden-ranked ontology (§7), not infinite. Completeness is defined relative to that ontology.
- **A0.5** Geography is set to the **United States** for regulatory/patent status (FDA Orange Book, Purple Book). All patent/generic claims are US-jurisdiction unless a record explicitly overrides.

---

## §1 — Axioms (non-negotiable; every module obeys these)

1. **Two-column truth.** Each record carries exactly two therapeutic columns — `frontier_soc` and `generic_best` — plus a quantified gap between them. Never collapse them.
2. **Evidence tier separation.** Standard-of-care claims are sourced only from authoritative tiers (§5.2). Preprints (bioRxiv/medRxiv) populate a *separate, labeled* `emerging` field and may **never** fill a SoC cell.
3. **Generic = available, not merely off-patent.** A drug counts as generic only if patent/exclusivity has lapsed **and** ≥1 generic is approved **and** actively marketed **and** not in shortage (§4). A hospital cannot stock a molecule that exists only on paper.
4. **No naked cells.** No data field is populated without ≥1 structured `EvidenceRef`. Every cell carries a confidence score and a `last_verified` date.
5. **Stratify before comparing.** Disease therapy is a decision tree, not a drug. Comparison happens at the `(disease × line-of-therapy × biomarker × stage × population)` stratum, never at the bare disease level. Oncology and immunology break without this.
6. **Burden-ordered work.** The research queue is processed in descending order of disease burden (§7) so the highest-impact records are populated and verified first.
7. **Adversarial verification.** Each critical claim (frontier drug, generic drug, patent status) is cross-checked against ≥2 independent sources. Disagreement is surfaced, never silently resolved.

---

## §2 — The Correction the Agent Must Internalize

The user's instinct to search bioRxiv/medRxiv is correct **for the frontier of research**, and wrong **for standard of care**. The system exploits both, without conflation:

- `frontier_soc` ← Tier 1–3 sources (guidelines, FDA labels, landmark RCTs). This is "what a top hospital does Monday morning."
- `emerging` ← preprints, phase 1/2, conference abstracts. This is "what is coming." Rendered in a visually distinct, explicitly labeled band.

This is a feature, not a limitation: the dashboard shows the rigorous present **and** the unproven future, each correctly labeled, so the bleeding edge is visible without contaminating the truth of current care.

---

## §3 — Data Model (canonical schema)

The atomic object is the **Therapeutic Comparison Record (TCR)**, keyed by a disease stratum.

```jsonc
DiseaseNode {
  id,                     // ICD-11 code + internal slug
  name,
  system,                 // organ system / GBD chapter
  type,                   // "disease" | "symptom" | "syndrome"
  burden { dalys, prevalence, incidence, mortality },   // from GBD; drives weighting
  strata: [Stratum]       // expansions for comparison
}

Stratum { line_of_therapy, biomarker, stage, population }   // e.g. "1L, EGFR+, IV, adult"

TherapeuticComparisonRecord {
  disease_id, stratum,
  frontier_soc:   Regimen,
  generic_best:   Regimen,
  emerging:       [Regimen],        // preprint/pipeline, labeled NON-SoC
  gap:            GapMetrics,
  guideline_anchor: [EvidenceRef],  // ≥1 Tier-1/2 required
  confidence,                       // §9
  last_verified
}

Regimen {
  drugs: [DrugComponent],
  mechanism_class,
  efficacy: EfficacyProfile { endpoint, value, ci, comparator, trial_ref },
  safety:   SafetyProfile  { key_toxicities, discontinuation_rate },
  cost:     CostEstimate   { wac_monthly, generic_price_monthly, source },
  evidence: [EvidenceRef]
}

DrugComponent {
  inn, brand, rxnorm_id, unii,
  modality,                          // "small_molecule" | "biologic" | "cell_gene" | "device_combo"
  patent_status:  PatentStatus,
  generic_status: GenericStatus
}

PatentStatus {
  orange_book_patents: [{ patent_no, expiry, use_code }],   // small molecule
  purple_book:         { ref_product, exclusivity_expiry, biosimilars:[...] }, // biologic
  cliff_date,          // = max expiry over ALL blocking IP (last blocker to fall)
  sources: [src], retrieved
}

GenericStatus {
  generic_available: bool,           // computed per §4
  n_anda_marketed: int,
  biosimilars_marketed: int,
  in_shortage: bool,                 // FDA + ASHP
  first_generic_date,
  sources: [src], retrieved
}

EvidenceRef {
  source_type,    // "guideline" | "fda_label" | "systematic_review" | "rct" | "observational" | "preprint"
  authority_tier, // 1..5 ; preprint = excluded for SoC
  citation, doi_pmid, url, retrieved, corpus_tag
}

GapMetrics {
  endpoint_compared,
  efficacy_retention,     // R ∈ [0,1], §6
  evidence_quality,       // "head_to_head" | "network_meta" | "indirect_cross_trial"
  gap_class,              // NEGLIGIBLE | MODERATE | SUBSTANTIAL | TRANSFORMATIVE
  uncertainty            // CI on R
}
```

---

## §4 — Generic-Availability Determination (precise, shortage-aware)

For drug $d$, define generic availability $G(d) \in \{0,1\}$:

$$G(d) = \mathbb{1}\!\left[t_{\text{now}} > t_{\text{cliff}}(d)\right]\cdot \mathbb{1}\!\left[N_{\text{gen}}(d) \ge 1\right]\cdot \mathbb{1}\!\left[\neg S(d)\right]$$

**Variable definitions:**
- $t_{\text{now}}$ — current date at time of verification.
- $t_{\text{cliff}}(d)$ — *patent cliff date* — the latest expiry across **all** blocking intellectual property and regulatory exclusivities for $d$: $t_{\text{cliff}}(d) = \max_{p \in \mathcal{P}(d)} \text{expiry}(p)$, where $\mathcal{P}(d)$ is the set of all listed patents (Orange Book) and exclusivities (Orange/Purple Book) that block generic entry. Taking the **max** (not min) encodes patent thickets: the last blocker governs.
- $N_{\text{gen}}(d)$ — count of approved **and actively marketed** generics: ANDAs for small molecules, licensed biosimilars for biologics. Approval without marketing does not count.
- $S(d)$ — boolean: $d$ is on the FDA Drug Shortages list or ASHP shortage list at $t_{\text{now}}$. A shortaged generic is unstockable, so it fails availability.
- $\mathbb{1}[\cdot]$ — indicator function (1 if the predicate holds, else 0).

**This formula correctly rejects three failure modes a naive "is it old?" check accepts:** (i) expired patent but no generic ever launched; (ii) generic approved but withdrawn/unmarketed; (iii) generic exists but is in active shortage.

**Source binding (each term to a structured connector):**
- $t_{\text{cliff}}$ ← FDA **Orange Book** (small-molecule patents + exclusivity) and **Purple Book** (biologics + biosimilar exclusivity); cross-check **USPTO / Google Patents** for secondary/thicket patents.
- $N_{\text{gen}}$ ← FDA **Drugs@FDA** + Orange Book ANDA listings + **NDC Directory** (marketed status).
- $S$ ← **FDA Drug Shortages** database + **ASHP** shortage list.

**`generic_best` construction:** for a given stratum, the generic-best regimen is the therapy that maximizes efficacy retention $R$ (§6) **subject to** every component satisfying $G(d)=1$. This is an optimization over assemblable generic regimens, **not** "the historical drug." Where a multi-drug generic regimen beats any single generic agent, prefer it.

> **Biosimilar switch (expose as a global toggle):** biosimilars are regulatorily distinct from generics (351(k) vs ANDA). The system carries a boolean `treat_biosimilars_as_generic`. When **false** (strict), biologics with only biosimilar competition fail $G$. When **true**, they pass. This single toggle materially moves oncology/immunology coverage and must be user-controllable (§10, Formulary Simulator).

---

## §5 — Standard-of-Care (Frontier) Determination

### §5.1 Procedure
For each stratum: (1) retrieve the controlling **guideline** statement → extract the preferred regimen for that exact line/biomarker; (2) confirm the regimen's components are **FDA-approved** for that indication (DailyMed label); (3) anchor the efficacy claim to the **landmark RCT** the guideline cites. The frontier_soc cell is the intersection of guideline-preferred ∧ approved ∧ trial-substantiated.

### §5.2 Source-Authority Hierarchy (tier → weight $T$, used in §9)

| Tier | Source class | $T$ | Role |
|---|---|---|---|
| 1 | Current practice guidelines (NCCN, ASCO, ESMO, ESC, ACC/AHA, ADA Standards of Care, GOLD, GINA, KDIGO, ACR/EULAR, IDSA, APA, AAN, AASLD/EASL) | 1.00 | Defines SoC |
| 2 | FDA-approved labeling / DailyMed (indication + line) | 0.90 | Confirms approval |
| 3 | Landmark phase-3 RCT (peer-reviewed) | 0.75 | Substantiates efficacy |
| 4 | Systematic review / meta-analysis (Cochrane) | 0.60 | Supports / fills gaps |
| 5 | Observational / real-world evidence | 0.40 | Weak support only |
| — | **Preprint / phase 1–2 / abstract** | **0 for SoC** | Routes to `emerging` only |

**Hard rule:** a `frontier_soc` cell requires ≥1 Tier-1 **or** Tier-2 source. If only Tier 3–5 exists, mark the cell `PROVISIONAL`. Tier 0 (preprint) is structurally barred from this cell by Axiom 2.

---

## §6 — The Gap Metric (efficacy retention)

Define, per stratum, the **efficacy retention** $R \in [0,1]$ of the generic-best regimen relative to the frontier:

$$R = \frac{E_{\text{gen}}}{E_{\text{front}}}, \qquad E_x = \text{benefit of regimen } x \text{ vs common comparator } c_0 \text{ on primary endpoint } \mathcal{Y}$$

**Variable definitions:**
- $E_x$ — the effect size (signed so that larger = better) of regimen $x$ against a **common comparator** $c_0$, measured on the disease's primary endpoint $\mathcal{Y}$.
- $c_0$ — a shared reference arm for both regimens: placebo, best supportive care, or the oldest-still-used standard. Both $E_{\text{gen}}$ and $E_{\text{front}}$ must be expressed against the *same* $c_0$ on the *same* $\mathcal{Y}$.
- $\mathcal{Y}$ — the disease-defining primary endpoint. Endpoint-family encodings of $E_x$:
  - mortality / events: $E_x = \text{RRR}_x$ (relative risk reduction vs $c_0$).
  - time-to-event (OS, PFS): $E_x = 1 - \text{HR}_x$ (hazard ratio vs $c_0$), or $\Delta$median (months gained).
  - continuous biomarker (e.g. HbA1c, LDL, FEV₁): $E_x = $ absolute change vs $c_0$.
  - response: $E_x = \Delta\text{ORR}_x$ (objective response rate vs $c_0$).

**Gap class (ordinal binning of $R$):**

$$\text{gap\_class} = \begin{cases} \textbf{NEGLIGIBLE} & R \ge 0.90 \\ \textbf{MODERATE} & 0.70 \le R < 0.90 \\ \textbf{SUBSTANTIAL} & 0.40 \le R < 0.70 \\ \textbf{TRANSFORMATIVE} & R < 0.40 \end{cases}$$

**Assumptions flagged (proof hygiene):**
- **(A6.1)** $R$ is only directly valid when both regimens share $c_0$ and $\mathcal{Y}$. When head-to-head trials exist, compute $R$ directly and tag `evidence_quality = head_to_head` (high confidence).
- **(A6.2)** When only separate trials exist, estimate $E_{\text{gen}}, E_{\text{front}}$ via **network meta-analysis** against $c_0$; tag `network_meta` and widen the CI on $R$.
- **(A6.3)** When even that is impossible, use indirect cross-trial comparison; tag `indirect_cross_trial`, apply a confidence penalty, and render $R$ as a range, never a point.
- **(A6.4)** Ordinal classes absorb the heterogeneity of endpoints across diseases; do not over-interpret two-decimal $R$ values across different $\mathcal{Y}$.

---

## §7 — Disease Ontology & Prioritization

**Spine:** Global Burden of Disease (IHME GBD) Level-3 causes (~170), ranked by DALYs. **Overlay:** a clinical-pharmacology checklist guaranteeing every major drug-treated condition appears even if low-DALY. **Palliative axis:** symptom set — pain, nausea/vomiting, dyspnea, anxiety, insomnia, constipation, delirium, pruritus.

**Burden weight** for disease $i$:

$$w_i = \frac{D_i}{\sum_{j} D_j}, \qquad \sum_i w_i = 1$$

- $D_i$ — disability-adjusted life years (DALYs) for disease $i$ from GBD.
- $w_i$ — normalized burden weight; sets the **research-queue priority** (Axiom 6) and the system rollup below.

**System-level coverage (closes the loop to the original question):**

$$C_{\text{system}} = \sum_i w_i \, R_i^\star$$

- $R_i^\star$ — burden-stratum-aggregated efficacy retention of generic-best vs frontier for disease $i$ (weight strata within $i$ by sub-prevalence).
- $C_{\text{system}}$ — the data-driven, disease-resolved version of "what fraction of standard of care survives generic-only." The Formulary Simulator (§10) recomputes $C_{\text{system}}$ live under the biosimilar toggle.

**Strata expansion:** each disease expands across `line_of_therapy × biomarker × stage × population`. Oncology strata are mandatory and dense (e.g., NSCLC → {1L/2L} × {EGFR, ALK, KRAS-G12C, PD-L1-high, driver-negative} × stage). The agent generates strata from the controlling guideline's own decision tree.

---

## §8 — Research Pipeline (agent standard operating procedure)

Per disease, in $w_i$-descending order, execute the **eight-step record build**:

1. **Resolve ontology** — pull DiseaseNode + DALYs (GBD); generate strata from the Tier-1 guideline's decision tree.
2. **Frontier extraction** — for each stratum, read the controlling guideline → preferred regimen; confirm approval via DailyMed; bind the landmark RCT via `paperclip(PubMed)`. → fills `frontier_soc` + Tier-1/2/3 `EvidenceRef`s.
3. **Patent/regulatory resolution** — for **every** drug in the candidate generic space, compute $G(d)$ (§4) from Orange Book / Purple Book / Drugs@FDA / NDC / shortage lists. Never infer from prose.
4. **Generic-best optimization** — among regimens with all components $G(d)=1$, select the one maximizing $R$ (§6). → fills `generic_best`.
5. **Gap computation** — compute $R$, CI, `evidence_quality`, `gap_class` (§6); prefer head-to-head, fall back per A6.2–A6.4.
6. **Emerging scan** — `paperclip(bioRxiv, medRxiv)` + ClinicalTrials.gov (phase 2/3) for this stratum → fills `emerging`, labeled NON-SoC. **Never** allowed to alter columns from steps 2/4.
7. **Adversarial verification** (Axiom 7) — re-source frontier drug, generic drug, and each $t_{\text{cliff}}$ against a second independent source; record agreement → feeds $A$ in §9. Conflicts → `REVIEW` flag, surfaced in UI, not auto-resolved.
8. **Confidence + stamp** — compute $C_{\text{cell}}$ (§9), set `last_verified`, write TCR.

**`paperclip` query discipline:** queries are short, entity-anchored (`"<disease> <stratum> first-line randomized"`), and **routed by intent** — PubMed/Cochrane for SoC substantiation; bioRxiv/medRxiv strictly for `emerging`. Every returned passage is classified to an authority tier *before* use; tier-0 passages cannot enter SoC cells (enforced in code, not by convention).

---

## §9 — Verification & Anti-Hallucination Layer

**Per-cell confidence:**

$$C_{\text{cell}} = T \cdot A \cdot R_{\text{ec}}$$

- $T$ — authority-tier weight of the **highest-tier** source backing the cell (§5.2 table).
- $A$ — agreement factor $= n_{\text{concur}} / n_{\text{sources}}$, the fraction of independent sources consulted for this cell that concur.
- $R_{\text{ec}}$ — recency factor $= e^{-\lambda \tau}$, where $\tau$ is the age (years) of the controlling source and $\lambda$ is a domain decay constant ($\lambda$ small for stable guidelines, large for fast-moving oncology). $e$ is Euler's number.

**Enforced invariants (fail-closed):**
- No cell without ≥1 structured `EvidenceRef` (Axiom 4).
- SoC cell without a Tier-1/2 source → `PROVISIONAL`.
- Patent/generic status not traceable to Orange/Purple Book/FDA → `UNVERIFIABLE` (never a guess).
- Source disagreement on a critical claim → `REVIEW` (surfaced; blocks "verified" badge).
- `last_verified` older than the domain re-verification interval → record marked `STALE` and re-queued.
- Explicit status enum per regimen: `approved` ∣ `guideline_preferred` ∣ `investigational` — rendered as distinct UI states; an `investigational` item can never occupy `frontier_soc`.

---

## §10 — Frontend Specification (the dashboard)

### §10.1 Views
1. **Master Grid** — the core table. Rows = diseases (collapsible by organ system), expandable to strata. Columns: `Frontier SoC` · `Generic-Best` · `Gap class` · `R` · `Confidence` · `Verified?`. Sort/filter by system, gap severity, modality, generic-availability, confidence. Virtualized for large row counts.
2. **Disease Deep-Dive** (row click) — side-by-side regimen cards (frontier left, generic right): drugs, mechanism, efficacy with CIs and the named endpoint $\mathcal{Y}$, the computed $R$ with its evidence-quality tag, patent cliff dates per drug, full citation list (linked to DOI/PMID/Orange Book), and a clearly partitioned **Emerging** band beneath (preprints, styled as unproven).
3. **Gap Landscape** (the hero) — a heatmap/scatter of all diseases on axes **burden $w_i$** (x) × **gap $1-R$** (y), point size = mortality. The upper-right quadrant — high burden, high gap — is the answer to "where does generic-only kill." This is the signature visual.
4. **Formulary Simulator** — the `treat_biosimilars_as_generic` toggle (+ optional "exclude shortaged"); recomputes and displays $C_{\text{system}}$ (§7) live, with a delta readout showing how many points biosimilar access recovers and *in which systems*.

### §10.2 Provenance UX
Every value is hover/click-traceable to its `EvidenceRef` (source type, tier, retrieval date, link). A per-cell confidence chip ($C_{\text{cell}}$) and a `Verified ✓ / Review ⚠ / Provisional ◑ / Unverifiable ∅` state are always visible. No number appears without its receipt.

### §10.3 Design direction (ground it in the subject; avoid AI-default looks)
The subject's world is evidence-based medicine and regulatory precision — the artifact should read like a **clinical intelligence terminal**, not a marketing page. Deliberately avoid the three generic AI looks (cream-serif-terracotta; near-black-with-one-acid-accent; broadsheet hairline columns).

- **Palette (4–6 named hex):** instrument-panel neutrals with semantic gap-encoding. e.g. `--ink:#0B0E14` (deep slate base), `--panel:#141A24`, `--line:#26303E`, `--text:#D7E0EA`, and a *diverging clinical scale* for gap — `--gap-low:#3FB68B` (retained) → `--gap-mid:#E0B341` → `--gap-high:#D9534F` (lost). The gap scale is the only saturated color; everything else stays quiet (spend boldness in one place).
- **Typography (3 roles):** a precise grotesque display (e.g. *Söhne* / *Inter Tight* used with restraint) for headers; a readable text face for evidence prose; a **monospace** (e.g. *IBM Plex Mono* / *Berkeley Mono*) for all numerics — $R$, hazard ratios, dates, patent numbers — so data columns align and read as instrument output. Tabular figures mandatory.
- **Signature element:** the **gap spectrum bar** — a per-row horizontal encoding from frontier (anchored right) to generic-best (positioned by $R$), so each disease *physically shows* how far the generic falls short, the whole Master Grid reading as a field of retention bars. This, plus the Gap Landscape quadrant, is the one memorable device; keep all surrounding chrome disciplined.
- **Structure is information:** organ-system grouping and tier badges encode real taxonomy, not decoration. No numbered markers unless rendering an actual therapy sequence (lines of therapy *are* a real sequence — number those).
- **Copy:** name controls by what the clinician controls ("Allow biosimilars," "Show only high-gap"); failure/empty states give direction ("No Tier-1 guideline found for this stratum — showing provisional evidence"), never mood.
- **Quality floor (unannounced):** responsive to mobile, visible keyboard focus, reduced-motion respected, dense tables remain legible.

---

## §11 — Recommended Stack
- **Frontend:** Next.js (React) + TypeScript; TanStack Table (virtualized grid) + TanStack Query; Visx or D3 for the Gap Landscape heatmap; Tailwind with the token system above.
- **Backend / store:** Postgres (relational integrity for the TCR graph) + a document column for evidence blobs; a job runner for the §8 pipeline; vector index over retrieved passages for dedup/traceability.
- **Agent layer:** orchestrator invoking `paperclip` (literature) + structured connectors (Orange Book, Purple Book, Drugs@FDA, NDC, FDA/ASHP shortages, ClinicalTrials.gov, GBD); a tier-classifier guard that hard-blocks tier-0 → SoC.
- **Provenance:** every write carries source + retrieval timestamp; immutable evidence log.

---

## §12 — Build Plan (axioms → phases → concrete tasks)

**Phase 1 — Schema & ontology** *(Axioms 1,5; §3,§7)*
- Implement the TCR schema and DiseaseNode/Stratum tables.
- Ingest GBD Level-3 causes + DALYs; compute $w_i$; build the burden-ordered queue.
- Encode the symptom/palliative set.

**Phase 2 — Determination engines** *(Axioms 2,3; §4,§5)*
- Build `G(d)` engine wired to Orange Book / Purple Book / Drugs@FDA / NDC / shortage lists.
- Build the SoC extractor wired to guideline sources + DailyMed; implement the tier-classifier guard (tier-0 → SoC = hard error).

**Phase 3 — Gap & evidence** *(Axiom 4; §6,§9)*
- Implement $R$ computation with the three evidence-quality paths (head-to-head / network-meta / indirect) and CI handling.
- Implement $C_{\text{cell}}$ and the fail-closed invariants; wire `paperclip` for SoC substantiation and emerging scan.

**Phase 4 — Pipeline run** *(Axioms 6,7; §8)*
- Execute the eight-step build across the queue, top burden first.
- Adversarial cross-verification; populate `REVIEW`/`PROVISIONAL`/`UNVERIFIABLE` states.

**Phase 5 — Frontend** *(§10)*
- Master Grid (with gap spectrum bars) → Deep-Dive → Gap Landscape → Formulary Simulator.
- Provenance UX on every cell; biosimilar toggle recomputing $C_{\text{system}}$.

**Phase 6 — Hardening**
- Re-verification scheduler (staleness → re-queue); coverage audit against §13; mobile/a11y floor.

---

## §13 — Definition of Done (proof obligations)

The build is complete iff:
- **(P1)** 100% of ontology DiseaseNodes (§7) have ≥1 fully-populated TCR per guideline-defined stratum.
- **(P2)** Every `frontier_soc` cell traces to ≥1 Tier-1/2 source; zero SoC cells reference a preprint (Axiom 2 enforced in code).
- **(P3)** Every `generic_best` component satisfies $G(d)=1$ with structured-source provenance for each of $t_{\text{cliff}}$, $N_{\text{gen}}$, $S$ (§4).
- **(P4)** Every TCR carries a computed $R$ with evidence-quality tag and CI, and a non-null $C_{\text{cell}}$.
- **(P5)** No cell is `UNVERIFIABLE` without being visibly flagged; no `REVIEW` conflict is auto-resolved.
- **(P6)** The Gap Landscape renders all diseases on $(w_i, 1-R)$; the Formulary Simulator recomputes $C_{\text{system}}$ live under the biosimilar toggle.
- **(P7)** Every rendered value is traceable in ≤2 clicks to its `EvidenceRef`.

Anything less is not done.
