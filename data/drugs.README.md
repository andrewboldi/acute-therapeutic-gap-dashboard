# `data/drugs.json` — Drug Encyclopedia data foundation

A **sourced**, provenance-stamped index of every drug referenced across
`data/tcrs/*.json`, keyed by INN. Built by `pipeline/src/buildDrugIndex.ts`
(shape defined in `pipeline/src/drugIndex.ts`). View/modal code should read this
file; it never needs to call PubChem/openFDA itself.

> **Core rule — nothing is invented.** Every SMILES, brand, manufacturer, and
> excipient here came from a public authority (PubChem or openFDA). When a source
> returned no data, the field is `null`/`[]` and the absence is recorded in the
> entry's `notes[]`. A `null` structure means "no small-molecule structure / not
> found", **not** "unknown — go guess one". Treat a missing field as missing.

## Sources

| Block                        | Source                                                                 |
| ---------------------------- | ---------------------------------------------------------------------- |
| `structure` (SMILES/InChI)   | PubChem PUG-REST `compound/name/{INN}/property/...`                     |
| `brands`                     | openFDA `/drug/ndc.json?search=generic_name:"{INN}"`                    |
| `excipient_records`          | openFDA `/drug/label.json?search=openfda.generic_name:"{INN}"` (`inactive_ingredient`) |

Every sourced block carries `provenance { source, url, retrieved }` where
`retrieved` is the query date (`2026-06-23` for the current build).

## Top-level shape

```jsonc
{
  "meta": {
    "generated": "2026-06-23",
    "generator": "pipeline/src/buildDrugIndex.ts",
    "distinct_inns_total": 507,   // distinct INNs found across all TCRs
    "sourced_count": 50,          // how many are present in `drugs` this build
    "sources": [ ... ],
    "notes": "..."
  },
  "drugs": {
    "<inn>": DrugIndexEntry,      // keyed by lowercase INN, ordered by ref_count desc
    ...
  }
}
```

`sourced_count < distinct_inns_total` is expected: the builder sources a lead
batch (the most-referenced drugs) first and is **resumable** — re-running with a
higher `LIMIT` accumulates more entries without re-fetching cached ones.

## `DrugIndexEntry`

```ts
interface DrugIndexEntry {
  inn: string;              // key — lowercase INN exactly as referenced in the TCRs
  rxnorm_id: string | null; // only if present on the TCR drug record (none in this corpus)
  unii: string | null;      // only if present on the TCR drug record
  modality: "small_molecule" | "biologic" | "cell_gene" | "device_combo" | null; // from the TCR
  ref_count: number;        // # of TCR drug-records that reference this INN (popularity)

  structure: ChemStructure | null;   // null for biologics/large molecules with no small-mol structure
  brands: BrandName[];               // distinct (brand, manufacturer) pairs
  brands_provenance: Provenance | null;
  excipient_records: ExcipientRecord[];   // per labeled product that lists inactive ingredients
  excipients_provenance: Provenance | null;

  notes: string[];          // what could NOT be sourced and why (audit trail)
}

interface ChemStructure {
  pubchem_cid: number | null;
  smiles: string | null;    // PubChem ConnectivitySMILES (canonical connectivity form)
  inchi: string | null;
  inchikey: string | null;
  matched_name: string | null;  // PubChem Title for the CID — used to cross-check the name match
  provenance: Provenance;
}

interface BrandName {
  brand_name: string;
  manufacturer: string | null;  // openFDA labeler_name (or manufacturer_name)
}

interface ExcipientRecord {
  product_ndc: string | null;   // the product the inactive-ingredient list was read from
  brand_name: string | null;
  manufacturer: string | null;
  raw: string;                  // the inactive_ingredient text exactly as openFDA returned it
  excipients: Excipient[];
}

interface Excipient {
  name: string;            // ingredient name as listed by the source
  amount: string | null;   // a quantity ONLY if the source stated one (excipients usually have none)
  quantified: boolean;     // true only when `amount` came from the source
}

interface Provenance {
  source: string;          // human label, e.g. "PubChem PUG-REST"
  url: string;             // exact query URL hit
  retrieved: string;       // ISO date (2026-06-23)
}
```

## `quantified` / `amount` semantics (important)

- **Active-ingredient strength** is normally quantitative (e.g. "5 mg"), but this
  index does not assert active-drug strength as a fact — it captures **inactive
  ingredients (excipients)**, which SPL labels list **without amounts**.
- Therefore every `Excipient` here currently has `amount: null` and
  `quantified: false`. A consumer must **never** display an excipient amount that
  is `null` — there simply is no sourced quantity. `quantified: true` would only
  appear if a source explicitly stated an amount for that ingredient.
- The full `raw` SPL string is preserved on every `ExcipientRecord` so a consumer
  can always re-derive or audit the split list against the source text.

## Reading `notes[]`

`notes[]` is the honest record of gaps. Common entries:

- `structure: null — no small-molecule structure (modality=biologic)` — expected
  for antibodies/peptides; render modality, not a structure.
- `structure: null — PubChem returned no compound for this name` — PubChem had no
  hit for that exact INN string.
- `structure: PubChem CID <n> title "<title>" does not obviously match INN "<inn>" — verify hit`
  — the structure was found but PubChem's title is a **synonym/IUPAC/brand** name
  (e.g. hydrocortisone→"Cortisol", oxaliplatin→its IUPAC name, acetylcysteine→
  "N-Acetyl-L-Cysteine", piperacillin-tazobactam→"Zosyn"). These are correct hits
  flagged for human review by a conservative token-overlap check — **not** errors.
- `brands: none listed in openFDA NDC for this generic_name` — e.g. fixed-dose
  combinations whose `generic_name` differs from the INN string.
- `excipients: no inactive_ingredient field found ...` — injectables and many Rx
  SPLs omit the field; this is a real "source returned nothing", not a guess.

## Regenerating / expanding coverage

```bash
tsx pipeline/src/buildDrugIndex.ts                 # lead batch (default top 50 by ref_count)
LIMIT=150 tsx pipeline/src/buildDrugIndex.ts        # top 150
LIMIT=all tsx pipeline/src/buildDrugIndex.ts         # every distinct INN (~507)
ONLY="aspirin,dexamethasone" tsx pipeline/src/buildDrugIndex.ts   # specific INNs
```

Knobs: `LIMIT` (int | `all`, default `50`), `ONLY` (comma INNs), `DELAY_MS`
(politeness delay, default `250`), `CACHE_TTL_DAYS` (default `30`).

Raw API responses are cached under `data/cache/drugs/` (gitignored), so re-runs
are **idempotent and resumable** — only not-yet-fetched drugs hit the network,
and `data/drugs.json` is rebuilt from cache each run.
