// buildDrugIndex.ts — DATA foundation for the Drug Encyclopedia
// (bd: generics_therapeutic_dashboard-une).
//
// Reads the distinct INNs referenced across data/tcrs/*.json (each TCR has
// frontier_soc.drugs[].inn, generic_best.drugs[].inn, and emerging[].drugs[].inn),
// then sources — politely, with on-disk caching and small delays — per drug:
//   - chemical structure (canonical SMILES + InChI + InChIKey) from PubChem
//   - brand/trade names by manufacturer from openFDA /drug/ndc.json
//   - inactive ingredients / excipients from openFDA /drug/label.json
// and writes a SOURCED, provenance-stamped data/drugs.json keyed by INN.
//
// ANTI-HALLUCINATION: nothing is invented. A source that returns no data leaves
// the field null/empty and the gap is recorded in entry.notes. Raw API JSON is
// cached under data/cache/drugs/ so re-runs are idempotent and RESUMABLE — only
// not-yet-fetched drugs hit the network, and the artifact is rebuilt from cache
// each run so coverage grows incrementally.
//
// Usage:
//   tsx pipeline/src/buildDrugIndex.ts                # source the lead batch (default 50)
//   LIMIT=120 tsx pipeline/src/buildDrugIndex.ts      # source the top 120 by ref_count
//   LIMIT=all tsx pipeline/src/buildDrugIndex.ts       # source every distinct INN
//   ONLY="aspirin,dexamethasone" tsx pipeline/src/buildDrugIndex.ts
//
// Env knobs: LIMIT (int | "all", default 50), ONLY (comma INNs), DELAY_MS
// (per-request politeness delay, default 250), CACHE_TTL_DAYS (default 30).

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  type DrugIndexEntry,
  type Provenance,
  RETRIEVED_DATE,
  labelUrl,
  ndcUrl,
  parseBrands,
  parseExcipients,
  parsePubChem,
  pubchemPropertyUrl,
  pubchemTitleUrl,
} from "./drugIndex";
import { dailyMedExcipients, splListUrl } from "./connectors/dailyMed";

const ROOT = process.cwd();
const TCR_DIR = join(ROOT, "data", "tcrs");
const OUT_FILE = join(ROOT, "data", "drugs.json");
const CACHE_DIR = join(ROOT, "data", "cache", "drugs");

const DELAY_MS = Number(process.env.DELAY_MS ?? 250);
const CACHE_TTL_DAYS = Number(process.env.CACHE_TTL_DAYS ?? 30);
const ENV_LIMIT = process.env.LIMIT ?? "50";
const ONLY = (process.env.ONLY ?? "")
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------
// 1. Distinct INNs from the TCRs (ranked by reference count)
// ---------------------------------------------------------------------------

interface InnInfo {
  inn: string;
  ref_count: number;
  modality: string | null;
  rxnorm_id: string | null;
  unii: string | null;
}

function collectInns(): InnInfo[] {
  const files = readdirSync(TCR_DIR).filter((f) => f.endsWith(".json"));
  const map = new Map<string, InnInfo>();
  const addDrug = (d: unknown): void => {
    if (!d || typeof d !== "object") return;
    const rec = d as Record<string, unknown>;
    const innRaw = rec["inn"];
    if (typeof innRaw !== "string" || !innRaw.trim()) return;
    const inn = innRaw.trim().toLowerCase();
    const cur = map.get(inn) ?? {
      inn,
      ref_count: 0,
      modality: null as string | null,
      rxnorm_id: null as string | null,
      unii: null as string | null,
    };
    cur.ref_count += 1;
    if (!cur.modality && typeof rec["modality"] === "string") cur.modality = rec["modality"] as string;
    // rxnorm may appear as rxnorm_id or rxnorm; unii as unii (rare in this corpus)
    const rx = rec["rxnorm_id"] ?? rec["rxnorm"];
    if (!cur.rxnorm_id && (typeof rx === "string" || typeof rx === "number")) cur.rxnorm_id = String(rx);
    if (!cur.unii && typeof rec["unii"] === "string") cur.unii = rec["unii"] as string;
    map.set(inn, cur);
  };
  const addArr = (arr: unknown): void => {
    if (Array.isArray(arr)) for (const d of arr) addDrug(d);
  };
  for (const f of files) {
    const t = JSON.parse(readFileSync(join(TCR_DIR, f), "utf8")) as Record<string, unknown>;
    const fs = t["frontier_soc"] as Record<string, unknown> | undefined;
    const gb = t["generic_best"] as Record<string, unknown> | undefined;
    if (fs) addArr(fs["drugs"]);
    if (gb) addArr(gb["drugs"]);
    const em = t["emerging"];
    if (Array.isArray(em)) for (const e of em) addArr((e as Record<string, unknown>)["drugs"]);
  }
  return [...map.values()].sort(
    (a, b) => b.ref_count - a.ref_count || a.inn.localeCompare(b.inn),
  );
}

// ---------------------------------------------------------------------------
// 2. Polite fetch + per-drug raw cache (resumable)
// ---------------------------------------------------------------------------

function ensureDir(dir: string): void {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
}

function safeKey(inn: string): string {
  return inn.replace(/[^a-z0-9]+/gi, "_").toLowerCase();
}

interface CacheEnvelope<T> {
  url: string;
  retrieved: string;
  data: T;
}

/**
 * Cache a raw API response on disk keyed by drug+source. On a fresh (or stale)
 * key, run the network fetch ONCE and persist. Returns the parsed JSON, or null
 * on a fetch failure (network/timeout) — distinct from a successful empty/no-hit
 * response, which is cached normally. We DO cache PubChem 404 Faults and openFDA
 * NOT_FOUND bodies, because "no such compound / no products" is a real answer.
 */
async function cachedFetch<T>(
  inn: string,
  tag: string,
  url: string,
): Promise<{ data: T; fromCache: boolean } | null> {
  ensureDir(CACHE_DIR);
  const file = join(CACHE_DIR, `${safeKey(inn)}.${tag}.json`);
  if (existsSync(file)) {
    try {
      const env = JSON.parse(readFileSync(file, "utf8")) as CacheEnvelope<T>;
      return { data: env.data, fromCache: true };
    } catch {
      /* corrupt cache file — refetch below */
    }
  }
  // Network fetch with light retry; openFDA 404 with NOT_FOUND and PubChem
  // PUGREST.NotFound are returned as JSON (a real answer) — keep them.
  let lastErr = "unknown";
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(25_000) });
      // openFDA returns HTTP 404 + {error:{code:"NOT_FOUND"}} for zero matches.
      // PubChem returns HTTP 404 + {Fault:{Code:"PUGREST.NotFound"}}. Both are
      // valid "nothing here" answers we want to cache, so parse JSON regardless.
      const ct = res.headers.get("content-type") ?? "";
      if (res.ok || res.status === 404) {
        if (ct.includes("json") || res.status === 404 || res.ok) {
          const data = (await res.json().catch(() => null)) as T | null;
          if (data !== null) {
            const env: CacheEnvelope<T> = { url, retrieved: RETRIEVED_DATE, data };
            writeFileSync(file, JSON.stringify(env));
            return { data, fromCache: false };
          }
        }
      }
      lastErr = `HTTP ${res.status}`;
    } catch (e) {
      lastErr = e instanceof Error ? e.message : String(e);
    }
    await delay(300 * 2 ** attempt);
  }
  console.warn(`    ! fetch failed (${tag}) for "${inn}": ${lastErr}`);
  return null; // genuine failure — caller records the gap, retries next run
}

// ---------------------------------------------------------------------------
// 3. Source one drug
// ---------------------------------------------------------------------------

async function sourceDrug(info: InnInfo): Promise<DrugIndexEntry> {
  const notes: string[] = [];
  const entry: DrugIndexEntry = {
    inn: info.inn,
    rxnorm_id: info.rxnorm_id,
    unii: info.unii,
    modality: info.modality,
    ref_count: info.ref_count,
    structure: null,
    brands: [],
    brands_provenance: null,
    excipient_records: [],
    excipients_provenance: null,
    notes,
  };

  // --- PubChem structure ---------------------------------------------------
  const pubUrl = pubchemPropertyUrl(info.inn);
  const pub = await cachedFetch<Record<string, unknown>>(info.inn, "pubchem", pubUrl);
  if (!pub) {
    notes.push("structure: PubChem unreachable (will retry next run)");
  } else {
    // Cross-check the hit: fetch PubChem Title for the CID and compare to INN.
    let matchedName: string | null = null;
    const props = (pub.data as { PropertyTable?: { Properties?: Array<Record<string, unknown>> } })
      ?.PropertyTable?.Properties?.[0];
    const cid = props && typeof props["CID"] === "number" ? (props["CID"] as number) : null;
    if (cid !== null) {
      await delay(DELAY_MS);
      const title = await cachedFetch<Record<string, unknown>>(
        info.inn,
        "pubchem_title",
        pubchemTitleUrl(cid),
      );
      const tp = (title?.data as { PropertyTable?: { Properties?: Array<Record<string, unknown>> } })
        ?.PropertyTable?.Properties?.[0];
      if (tp && typeof tp["Title"] === "string") matchedName = tp["Title"] as string;
    }
    const structure = parsePubChem(pub.data as never, pubUrl, matchedName);
    if (structure) {
      entry.structure = structure;
      // Name cross-check: warn (and note) when PubChem's title shares no token
      // with the INN — possible wrong-compound hit to review.
      if (matchedName && !nameOverlap(info.inn, matchedName)) {
        notes.push(
          `structure: PubChem CID ${structure.pubchem_cid} title "${matchedName}" does not obviously match INN "${info.inn}" — verify hit`,
        );
      }
    } else {
      // No small-molecule structure: expected for biologic / cell_gene.
      const why =
        info.modality === "biologic" || info.modality === "cell_gene"
          ? `no small-molecule structure (modality=${info.modality})`
          : "PubChem returned no compound for this name";
      notes.push(`structure: null — ${why}`);
    }
  }

  await delay(DELAY_MS);

  // --- openFDA brand names -------------------------------------------------
  const brandsUrl = ndcUrl(info.inn, 100);
  const ndc = await cachedFetch<Record<string, unknown>>(info.inn, "ndc", brandsUrl);
  if (!ndc) {
    notes.push("brands: openFDA /drug/ndc unreachable (will retry next run)");
  } else {
    const brands = parseBrands(ndc.data as never);
    entry.brands = brands;
    const prov: Provenance = { source: "openFDA /drug/ndc.json", url: brandsUrl, retrieved: RETRIEVED_DATE };
    entry.brands_provenance = prov;
    if (brands.length === 0) notes.push("brands: none listed in openFDA NDC for this generic_name");
  }

  await delay(DELAY_MS);

  // --- openFDA excipients (PRIMARY) ----------------------------------------
  const exUrl = labelUrl(info.inn, 5);
  const lab = await cachedFetch<Record<string, unknown>>(info.inn, "label", exUrl);
  if (!lab) {
    notes.push("excipients: openFDA /drug/label unreachable (will retry next run)");
  } else {
    const recs = parseExcipients(lab.data as never);
    entry.excipient_records = recs;
    const prov: Provenance = {
      source: "openFDA /drug/label.json (inactive_ingredient)",
      url: exUrl,
      retrieved: RETRIEVED_DATE,
    };
    entry.excipients_provenance = prov;
    if (recs.length === 0)
      notes.push("excipients: no inactive_ingredient field found in openFDA labels for this generic_name");
  }

  // --- DailyMed SPL excipients (FALLBACK) ----------------------------------
  // openFDA's inactive_ingredient field is missing for most products. When the
  // primary path produced ZERO excipient records, pull STRUCTURED inactive
  // ingredients from DailyMed SPL XML (classCode=IACT). Each returned record
  // already carries DailyMed provenance; mirror it onto the entry.
  if (entry.excipient_records.length === 0) {
    await delay(DELAY_MS);
    let dm: Awaited<ReturnType<typeof dailyMedExcipients>> = [];
    try {
      dm = await dailyMedExcipients(info.inn);
    } catch (e) {
      notes.push(`excipients: DailyMed fallback failed (${e instanceof Error ? e.message : String(e)})`);
    }
    if (dm.length > 0) {
      entry.excipient_records = dm;
      entry.excipients_provenance = {
        source: "DailyMed SPL (inactive ingredients, classCode=IACT)",
        url: dm[0]!.source_url ?? splListUrl(info.inn),
        retrieved: RETRIEVED_DATE,
      };
      notes.push(`excipients: sourced from DailyMed SPL fallback (${dm.length} product(s)) — openFDA had none`);
    }
  }

  return entry;
}

/** True if the INN and a PubChem title share a normalized word token. */
function nameOverlap(inn: string, title: string): boolean {
  const norm = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .replace(/[^a-z0-9 ]+/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 4),
    );
  const a = norm(inn);
  const b = norm(title);
  for (const w of a) if (b.has(w)) return true;
  // Also accept substring containment (salt names: "morphine sulfate" ⊂ title).
  const ai = inn.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const ti = title.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return ai.length >= 4 && (ti.includes(ai) || ai.includes(ti));
}

// ---------------------------------------------------------------------------
// 4. Merge with any existing artifact (resumable accumulation) and write
// ---------------------------------------------------------------------------

interface DrugsArtifact {
  meta: {
    generated: string;
    generator: string;
    distinct_inns_total: number;
    sourced_count: number;
    sources: string[];
    notes: string;
  };
  drugs: Record<string, DrugIndexEntry>;
}

function loadExisting(): Record<string, DrugIndexEntry> {
  if (!existsSync(OUT_FILE)) return {};
  try {
    const j = JSON.parse(readFileSync(OUT_FILE, "utf8")) as DrugsArtifact;
    return j.drugs ?? {};
  } catch {
    return {};
  }
}

async function main(): Promise<void> {
  const all = collectInns();
  const totalDistinct = all.length;

  let targets: InnInfo[];
  if (ONLY.length > 0) {
    const want = new Set(ONLY);
    targets = all.filter((d) => want.has(d.inn));
  } else if (ENV_LIMIT === "all") {
    targets = all;
  } else {
    const n = Math.max(0, Number(ENV_LIMIT) || 50);
    targets = all.slice(0, n);
  }

  console.log(
    `[buildDrugIndex] ${totalDistinct} distinct INNs in data/tcrs; sourcing ${targets.length} this run ` +
      `(LIMIT=${ENV_LIMIT}${ONLY.length ? `, ONLY=${ONLY.length}` : ""}, delay=${DELAY_MS}ms).`,
  );

  const drugs = loadExisting();
  let done = 0;
  for (const info of targets) {
    done++;
    const cachedAlready =
      existsSync(join(CACHE_DIR, `${safeKey(info.inn)}.pubchem.json`)) &&
      existsSync(join(CACHE_DIR, `${safeKey(info.inn)}.ndc.json`)) &&
      existsSync(join(CACHE_DIR, `${safeKey(info.inn)}.label.json`));
    process.stdout.write(
      `  [${done}/${targets.length}] ${info.inn} (×${info.ref_count}, ${info.modality})${cachedAlready ? " [cache]" : ""} ... `,
    );
    try {
      const entry = await sourceDrug(info);
      drugs[info.inn] = entry;
      const s = entry.structure ? "struct✓" : "struct∅";
      console.log(`${s} brands=${entry.brands.length} excRec=${entry.excipient_records.length}`);
    } catch (e) {
      console.log(`ERROR: ${e instanceof Error ? e.message : String(e)}`);
    }
    // Persist incrementally so a long run is crash-safe / resumable.
    writeArtifact(drugs, totalDistinct);
  }

  writeArtifact(drugs, totalDistinct);
  const sourced = Object.keys(drugs).length;
  console.log(
    `\n[buildDrugIndex] wrote ${OUT_FILE} — ${sourced}/${totalDistinct} distinct INNs sourced.`,
  );
}

function writeArtifact(drugs: Record<string, DrugIndexEntry>, totalDistinct: number): void {
  // Keep entries sorted by ref_count desc for deterministic, review-friendly output.
  const ordered: Record<string, DrugIndexEntry> = {};
  for (const [, e] of Object.entries(drugs).sort(
    (a, b) => b[1].ref_count - a[1].ref_count || a[0].localeCompare(b[0]),
  )) {
    ordered[e.inn] = e;
  }
  const artifact: DrugsArtifact = {
    meta: {
      generated: RETRIEVED_DATE,
      generator: "pipeline/src/buildDrugIndex.ts",
      distinct_inns_total: totalDistinct,
      sourced_count: Object.keys(ordered).length,
      sources: [
        "PubChem PUG-REST (chemical structure: SMILES/InChI/InChIKey)",
        "openFDA /drug/ndc.json (brand_name + labeler_name)",
        "openFDA /drug/label.json (inactive_ingredient excipients)",
      ],
      notes:
        "All facts sourced; nothing invented. Empty/null fields mean the source returned no data (see per-drug notes). retrieved dates stamp each sourced block. See data/drugs.README.md for the shape + provenance/quantified semantics.",
    },
    drugs: ordered,
  };
  writeFileSync(OUT_FILE, JSON.stringify(artifact, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
