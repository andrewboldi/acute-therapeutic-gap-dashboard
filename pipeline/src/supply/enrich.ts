// enrich.ts — identity and "how it's made" sources for every ingredient in the chains.
//
//   - PubChem "Methods of Manufacturing" notes for each drug with a PubChem CID
//   - FDA GSRS identity for every UNII seen on the harvested labels (active
//     ingredient forms and inactive ingredients)
//
// Runs after harvest.ts. Caches compact parsed results under data/cache/supply/.
// Usage: tsx pipeline/src/supply/enrich.ts
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gsrsUrl, parseGsrs } from "./gsrs";
import { SUPPLY_CACHE } from "./harvest";
import { parsePubchemMfg, pubchemMfgUrl } from "./howMade";
import type { SplRecord } from "./spl";

const ROOT = process.cwd();
const MFG_DIR = join(SUPPLY_CACHE, "pubchem-mfg");
const CID_DIR = join(SUPPLY_CACHE, "pubchem-cid");
const GSRS_DIR = join(SUPPLY_CACHE, "gsrs");
const SPL_DIR = join(SUPPLY_CACHE, "spl");

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson(url: string, tries = 4): Promise<{ ok: true; json: unknown } | { ok: false; status: number }> {
  let status = 0;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(45_000) });
      if (res.ok) return { ok: true, json: await res.json() };
      status = res.status;
      if (res.status === 404 || res.status === 400) break;
    } catch {
      status = -1;
    }
    await delay(1000 * 2 ** i);
  }
  return { ok: false, status };
}

async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (next < items.length) await fn(items[next++]!);
    }),
  );
}

async function pubchemNotes(cids: number[]): Promise<void> {
  mkdirSync(MFG_DIR, { recursive: true });
  const todo = cids.filter((c) => !existsSync(join(MFG_DIR, `${c}.json`)));
  console.log(`PubChem manufacturing notes: ${cids.length} CIDs, ${todo.length} to fetch`);
  let done = 0;
  // PubChem asks for ≤5 requests/second.
  await pool(todo, 2, async (cid) => {
    const r = await getJson(pubchemMfgUrl(cid));
    const notes = r.ok ? parsePubchemMfg(r.json) : [];
    writeFileSync(join(MFG_DIR, `${cid}.json`), JSON.stringify({ cid, status: r.ok ? 200 : r.status, notes }));
    await delay(450);
    if (++done % 100 === 0) console.log(`  ${done}/${todo.length}`);
  });
}

export function cidFile(name: string): string {
  return join(CID_DIR, `${name.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 120)}.json`);
}

/** PubChem compound ids for active-moiety names (e.g. "PIPERACILLIN"), for their manufacturing notes. */
async function pubchemCids(names: string[]): Promise<number[]> {
  mkdirSync(CID_DIR, { recursive: true });
  const todo = names.filter((n) => !existsSync(cidFile(n)));
  console.log(`PubChem name lookups: ${names.length} names, ${todo.length} to fetch`);
  await pool(todo, 2, async (name) => {
    const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(name)}/cids/JSON`;
    const r = await getJson(url, 2);
    const cid = r.ok ? ((r.json as { IdentifierList?: { CID?: number[] } }).IdentifierList?.CID?.[0] ?? null) : null;
    writeFileSync(cidFile(name), JSON.stringify({ name, cid, url }));
    await delay(450);
  });
  return names
    .map((n) => (JSON.parse(readFileSync(cidFile(n), "utf8")) as { cid: number | null }).cid)
    .filter((c): c is number => typeof c === "number");
}

async function gsrsIdentities(uniis: string[]): Promise<void> {
  mkdirSync(GSRS_DIR, { recursive: true });
  const todo = uniis.filter((u) => !existsSync(join(GSRS_DIR, `${u}.json`)));
  console.log(`GSRS identities: ${uniis.length} UNIIs, ${todo.length} to fetch`);
  let done = 0;
  await pool(todo, 3, async (unii) => {
    const r = await getJson(gsrsUrl(unii));
    const id = r.ok ? parseGsrs(r.json, unii) : null;
    writeFileSync(join(GSRS_DIR, `${unii}.json`), JSON.stringify(id ?? { unii, missing: true, status: r.ok ? "unparsed" : r.status }));
    await delay(200);
    if (++done % 200 === 0) console.log(`  ${done}/${todo.length}`);
  });
}

async function main(): Promise<void> {
  const drugs = JSON.parse(readFileSync(join(ROOT, "data", "drugs.json"), "utf8")) as {
    drugs: Record<string, { structure: { pubchem_cid: number | null } | null }>;
  };
  const cids = [
    ...new Set(
      Object.values(drugs.drugs)
        .map((d) => d.structure?.pubchem_cid)
        .filter((c): c is number => typeof c === "number"),
    ),
  ];
  const uniis = new Set<string>();
  const moieties = new Set<string>();
  for (const f of readdirSync(SPL_DIR)) {
    const rec = JSON.parse(readFileSync(join(SPL_DIR, f), "utf8")) as SplRecord & { missing?: boolean };
    if (rec.missing) continue;
    for (const p of rec.products) {
      for (const a of p.actives) {
        if (a.unii) uniis.add(a.unii);
        if (a.moietyUnii) uniis.add(a.moietyUnii);
        moieties.add(a.moiety ?? a.name);
      }
      for (const i of p.inactives) if (i.unii) uniis.add(i.unii);
    }
  }
  const gsrs = gsrsIdentities([...uniis].sort());
  const moietyCids = await pubchemCids([...moieties].sort());
  await pubchemNotes([...new Set([...cids, ...moietyCids])]);
  await gsrs;
  console.log("enrich done");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
