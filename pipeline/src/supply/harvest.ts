// harvest.ts — fetch the FDA data behind each drug's supply chain.
//
//   1. FDA establishment registry (drls_reg.zip) and bulk-ingredient listings
//      (ndc_unfinished.zip): two small files, re-downloaded when older than TTL.
//   2. openFDA NDC products for each drug → one label per FDA application
//      (select.ts) → the DailyMed SPL for each chosen label, parsed to a compact
//      record (spl.ts). Only the parsed record is cached, never the full XML,
//      so the cache stays a few MB.
//
// Usage: tsx pipeline/src/supply/harvest.ts
// Env: ONLY="heparin,dexamethasone"  CAP=30 (labels per drug)  CONCURRENCY=4
//      TTL_DAYS=30
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { aliasFor } from "./aliases";
import { BULK_URL } from "./bulk";
import { REGISTRY_URL } from "./registry";
import { type NdcProduct, selectLabels, trimNdc } from "./select";
import { parseSpl } from "./spl";

const pexec = promisify(execFile);
const ROOT = process.cwd();
export const SUPPLY_CACHE = join(ROOT, "data", "cache", "supply");
const NDC_DIR = join(SUPPLY_CACHE, "ndc");
const SPL_DIR = join(SUPPLY_CACHE, "spl");
export const HARVEST_FILE = join(SUPPLY_CACHE, "harvest.json");

const CAP = Number(process.env.CAP ?? 30);
const CONCURRENCY = Number(process.env.CONCURRENCY ?? 4);
const TTL_DAYS = Number(process.env.TTL_DAYS ?? 30);
const ONLY = (process.env.ONLY ?? "")
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const fresh = (f: string, days = TTL_DAYS) => existsSync(f) && Date.now() - statSync(f).mtimeMs < days * 864e5;
const safe = (s: string) => s.replace(/[^a-z0-9]+/gi, "_").toLowerCase().slice(0, 120);

async function getText(url: string, tries = 4): Promise<{ ok: true; text: string } | { ok: false; status: number }> {
  let status = 0;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(45_000) });
      if (res.ok) return { ok: true, text: await res.text() };
      status = res.status;
      if (res.status === 404) break;
    } catch {
      status = -1;
    }
    await delay(800 * 2 ** i);
  }
  return { ok: false, status };
}

/** Download + unzip one FDA zip, returning the text of `member`. */
async function fdaZipText(url: string, member: string): Promise<string> {
  const zip = join(SUPPLY_CACHE, url.split("/").pop()!);
  const out = join(SUPPLY_CACHE, member);
  if (!fresh(out, 7)) {
    const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
    await pexec("unzip", ["-o", zip, member, "-d", SUPPLY_CACHE]);
  }
  return readFileSync(out, "latin1");
}

export async function loadFdaFiles(): Promise<{ registryText: string; bulkText: string }> {
  mkdirSync(SUPPLY_CACHE, { recursive: true });
  return {
    registryText: await fdaZipText(REGISTRY_URL, "drls_reg.txt"),
    bulkText: await fdaZipText(BULK_URL, "unfinished_product.txt"),
  };
}

// ---------------------------------------------------------------------------
// openFDA NDC
// ---------------------------------------------------------------------------

const NDC_BASE = "https://api.fda.gov/drug/ndc.json";
const APPROVED_FILTER =
  '(marketing_category:"NDA" OR marketing_category:"ANDA" OR marketing_category:"BLA" OR marketing_category:"NDA AUTHORIZED GENERIC")';

export function ndcUrl(query: string, approvedOnly = false): string {
  const q = `generic_name:"${query.replace(/"/g, "")}"${approvedOnly ? ` AND ${APPROVED_FILTER}` : ""}`;
  return `${NDC_BASE}?search=${encodeURIComponent(q)}&limit=1000`;
}

let lastOpenFda = 0;
async function openFdaPolite(): Promise<void> {
  // openFDA without a key allows 240 requests/minute; stay well under.
  const wait = lastOpenFda + 350 - Date.now();
  if (wait > 0) await delay(wait);
  lastOpenFda = Date.now();
}

async function ndcProducts(query: string): Promise<{ products: NdcProduct[]; total: number; urls: string[] }> {
  const file = join(NDC_DIR, `${safe(query)}.json`);
  if (fresh(file)) return JSON.parse(readFileSync(file, "utf8"));
  const urls: string[] = [];
  const byNdc = new Map<string, NdcProduct>();
  let total = 0;
  for (const approvedOnly of [false, true]) {
    const url = ndcUrl(query, approvedOnly);
    await openFdaPolite();
    const r = await getText(url);
    if (!r.ok) {
      if (r.status === 404) break; // openFDA: no matches
      throw new Error(`openFDA ${url}: ${r.status}`);
    }
    urls.push(url);
    const j = JSON.parse(r.text) as { meta?: { results?: { total?: number } }; results?: Record<string, unknown>[] };
    const t = j.meta?.results?.total ?? 0;
    if (!approvedOnly) total = t;
    for (const x of j.results ?? []) {
      const p = trimNdc(x);
      byNdc.set(p.product_ndc, p);
    }
    if (!approvedOnly && t <= 1000) break; // first page already has everything
  }
  const out = { products: [...byNdc.values()], total, urls };
  mkdirSync(NDC_DIR, { recursive: true });
  writeFileSync(file, JSON.stringify(out));
  return out;
}

// ---------------------------------------------------------------------------
// DailyMed SPL
// ---------------------------------------------------------------------------

export function splXmlUrl(setid: string): string {
  return `https://dailymed.nlm.nih.gov/dailymed/services/v2/spls/${encodeURIComponent(setid)}.xml`;
}

export function splCacheFile(setid: string): string {
  return join(SPL_DIR, `${safe(setid)}.json`);
}

async function harvestSpl(setid: string): Promise<"cached" | "ok" | "missing"> {
  const file = splCacheFile(setid);
  if (fresh(file)) return "cached";
  const r = await getText(splXmlUrl(setid));
  const rec = r.ok ? parseSpl(r.text) : null;
  writeFileSync(file, JSON.stringify(rec ?? { missing: true, status: r.ok ? "unparseable" : r.status }));
  return rec ? "ok" : "missing";
}

async function pool<T>(items: T[], n: number, fn: (x: T, i: number) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (next < items.length) {
        const i = next++;
        await fn(items[i]!, i);
      }
    }),
  );
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

export interface HarvestEntry {
  inn: string;
  target: string;
  queries: string[];
  form: string | null;
  acceptAll: boolean;
  ndcTotal: number;
  ndcUrls: string[];
  matchedProducts: number;
  applications: number;
  companies: number;
  setids: string[];
  /** "combination": the drug is listed only inside combination products */
  mode?: "exact" | "combination";
}

interface DrugsFile {
  drugs: Record<string, { inn: string; modality: string | null }>;
}

async function main(): Promise<void> {
  mkdirSync(SPL_DIR, { recursive: true });
  await loadFdaFiles();
  const drugs = (JSON.parse(readFileSync(join(ROOT, "data", "drugs.json"), "utf8")) as DrugsFile).drugs;
  const inns = Object.values(drugs)
    .filter((d) => d.modality !== "device_combo")
    .map((d) => d.inn)
    .filter((inn) => ONLY.length === 0 || ONLY.includes(inn));

  const prev: Record<string, HarvestEntry> = existsSync(HARVEST_FILE)
    ? JSON.parse(readFileSync(HARVEST_FILE, "utf8"))
    : {};
  const entries: Record<string, HarvestEntry> = { ...prev };

  let i = 0;
  for (const inn of inns) {
    i++;
    const alias = aliasFor(inn);
    const queries = alias.queries ?? [inn];
    const target = alias.match ?? inn;
    const all: NdcProduct[] = [];
    let total = 0;
    const urls: string[] = [];
    try {
      for (const q of queries) {
        const r = await ndcProducts(q);
        all.push(...r.products);
        total += r.total;
        urls.push(...r.urls);
      }
    } catch (e) {
      console.warn(`[${i}/${inns.length}] ${inn}: openFDA failed (${(e as Error).message}) — keeping previous entry`);
      continue;
    }
    const sel = selectLabels(all, { target, form: alias.form, acceptAll: alias.acceptAll, cap: CAP });
    entries[inn] = {
      inn,
      target,
      queries,
      form: alias.form ?? null,
      acceptAll: alias.acceptAll ?? false,
      ndcTotal: total,
      ndcUrls: urls,
      matchedProducts: sel.matchedProducts,
      applications: sel.applications,
      companies: sel.companies,
      setids: sel.setids,
      mode: sel.mode,
    };
    if (i % 25 === 0 || sel.setids.length === 0) {
      console.log(`[${i}/${inns.length}] ${inn}: ${sel.matchedProducts} products, ${sel.applications} applications → ${sel.setids.length} labels`);
    }
  }
  writeFileSync(HARVEST_FILE, JSON.stringify(entries, null, 1));

  const setids = [...new Set(Object.values(entries).flatMap((e) => e.setids))];
  console.log(`labels to read: ${setids.length}`);
  const counts = { cached: 0, ok: 0, missing: 0 };
  let done = 0;
  await pool(setids, CONCURRENCY, async (s) => {
    const r = await harvestSpl(s);
    counts[r]++;
    done++;
    if (r !== "cached") await delay(120);
    if (done % 200 === 0) console.log(`  labels ${done}/${setids.length}`, counts);
  });
  console.log("labels done", counts);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
