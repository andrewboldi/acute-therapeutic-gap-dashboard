// build.ts — assemble data/supply-chain.json from the harvested caches.
//
// Offline: reads only what harvest.ts and enrich.ts cached, plus the curated
// data/supply/starting-materials.json. Also draws a structure SVG for every
// defined-chemical ingredient (RDKit, from FDA GSRS SMILES) into
// app/public/structures/unii/.
//
// Usage: tsx pipeline/src/supply/build.ts
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { RDKitLoader } from "@rdkit/rdkit";
import type { DrugChain, LabelStatement, MadeNote, StartingMaterial, SupplyChainFile } from "@acute/shared";
import { type HarvestInfo, assembleDrug } from "./assemble";
import { BULK_URL, parseBulkListings } from "./bulk";
import { cidFile } from "./enrich";
import { GSRS_BASE, type SubstanceIdentity } from "./gsrs";
import { HARVEST_FILE, SUPPLY_CACHE, splCacheFile } from "./harvest";
import { type MfgNote, type PatentRef, isCitationOnly, patentRefs, pubchemPageUrl, sameStatement, sourceStatements } from "./howMade";
import { REGISTRY_URL, parseRegistry } from "./registry";
import type { SplRecord } from "./spl";
import { tidySvg } from "./svg";

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const OUT = join(ROOT, "data", "supply-chain.json");
const STARTING = join(ROOT, "data", "supply", "starting-materials.json");
const SVG_DIR = join(ROOT, "app", "public", "structures", "unii");
const DRUG_CACHE = join(ROOT, "data", "cache", "drugs");

const safeKey = (s: string) => s.replace(/[^a-z0-9]+/gi, "_").toLowerCase();
const isoDate = (f: string) => (existsSync(f) ? new Date(statSync(f).mtimeMs).toISOString().slice(0, 10) : "not fetched");

function readJson<T>(f: string): T | null {
  try {
    return JSON.parse(readFileSync(f, "utf8")) as T;
  } catch {
    return null;
  }
}

function labelStatements(inn: string): LabelStatement[] {
  const env = readJson<{ url: string; data: { results?: { description?: string[]; openfda?: { spl_set_id?: string[] } }[] } | null }>(
    join(DRUG_CACHE, `${safeKey(inn)}.label.json`),
  );
  const out: LabelStatement[] = [];
  for (const r of env?.data?.results ?? []) {
    const setid = r.openfda?.spl_set_id?.[0];
    const url = setid ? `https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${setid}` : env!.url;
    for (const t of sourceStatements((r.description ?? []).join(" "))) {
      if (!out.some((o) => sameStatement(o.text, t))) out.push({ text: t, url });
    }
    if (out.length >= 3) break;
  }
  return out;
}

function mfgNotes(about: string, cid: number | null): MadeNote[] {
  if (!cid) return [];
  const f = join(SUPPLY_CACHE, "pubchem-mfg", `${cid}.json`);
  const rec = readJson<{ notes: MfgNote[] }>(f);
  return (rec?.notes ?? []).map((n) => ({
    ...n,
    about,
    cid,
    pubchemUrl: pubchemPageUrl(cid),
    citationOnly: isCitationOnly(n.text),
  }));
}

async function main(): Promise<void> {
  const harvest = readJson<Record<string, HarvestInfo & { inn: string }>>(HARVEST_FILE) ?? {};
  const regFile = join(SUPPLY_CACHE, "drls_reg.txt");
  const bulkFile = join(SUPPLY_CACHE, "unfinished_product.txt");
  const reg = parseRegistry(readFileSync(regFile, "latin1"));
  const bulk = parseBulkListings(readFileSync(bulkFile, "latin1"));
  const drugsFile = readJson<{ drugs: Record<string, { inn: string; modality: string | null; structure: { pubchem_cid: number | null } | null }> }>(
    join(ROOT, "data", "drugs.json"),
  )!;
  const starting = readJson<Record<string, StartingMaterial[]>>(STARTING) ?? {};

  const drugs: Record<string, DrugChain> = {};
  const usedDuns = new Set<string>();
  const usedUnii = new Set<string>();
  let withMakers = 0;
  let withSuppliers = 0;

  for (const d of Object.values(drugsFile.drugs)) {
    if (d.modality === "device_combo") continue;
    const h: HarvestInfo = harvest[d.inn] ?? {
      target: d.inn,
      form: null,
      acceptAll: false,
      matchedProducts: 0,
      applications: 0,
      companies: 0,
      ndcUrls: [],
      setids: [],
    };
    const records = h.setids
      .map((s) => readJson<SplRecord & { missing?: boolean }>(splCacheFile(s)))
      .filter((r): r is SplRecord => !!r && !(r as { missing?: boolean }).missing);
    const supply = assembleDrug(d.inn, h, records, reg, bulk);

    // How it's made: notes for each active moiety (and the drug's own CID), label source statements.
    const notes: MadeNote[] = [];
    const seenCid = new Set<number>();
    for (const c of supply.components) {
      const cid = readJson<{ cid: number | null }>(cidFile(c.moiety))?.cid ?? null;
      if (cid && !seenCid.has(cid)) {
        seenCid.add(cid);
        notes.push(...mfgNotes(c.moiety, cid));
      }
    }
    const drugCid = d.structure?.pubchem_cid ?? null;
    if (drugCid && !seenCid.has(drugCid)) notes.push(...mfgNotes(d.inn, drugCid));
    const patents: PatentRef[] = [];
    for (const n of notes) for (const p of patentRefs(n.text)) if (!patents.some((x) => x.number === p.number)) patents.push(p);

    drugs[d.inn] = {
      ...supply,
      modality: d.modality,
      made: { notes, patents, label: labelStatements(d.inn), startingMaterials: starting[d.inn] ?? [] },
    };
    for (const s of supply.sites) usedDuns.add(s.duns);
    for (const c of supply.components) {
      if (c.moietyUnii) usedUnii.add(c.moietyUnii);
      for (const f of c.forms) if (f.unii) usedUnii.add(f.unii);
    }
    for (const i of supply.inactive) if (i.unii) usedUnii.add(i.unii);
    if (supply.sites.some((s) => s.ops.includes("MANUFACTURE"))) withMakers++;
    if (supply.components.some((c) => c.suppliers.length > 0)) withSuppliers++;
  }

  // Sites: registry name + country (fall back to the label's spelling when unregistered).
  const sites: SupplyChainFile["sites"] = {};
  const labelNames = new Map<string, string>();
  for (const f of readdirSync(join(SUPPLY_CACHE, "spl"))) {
    const r = readJson<SplRecord & { missing?: boolean }>(join(SUPPLY_CACHE, "spl", f));
    if (!r || r.missing) continue;
    for (const e of r.establishments) if (!labelNames.has(e.duns)) labelNames.set(e.duns, e.name);
  }
  for (const duns of usedDuns) {
    const r = reg.byDuns.get(duns);
    sites[duns] = { name: r?.name ?? labelNames.get(duns) ?? duns, country: r?.country ?? null };
  }

  // Substances + structure drawings.
  const initRDKit = require("@rdkit/rdkit") as RDKitLoader;
  const RDKit = await initRDKit({ locateFile: () => require.resolve("@rdkit/rdkit/dist/RDKit_minimal.wasm") });
  mkdirSync(SVG_DIR, { recursive: true });
  const substances: SupplyChainFile["substances"] = {};
  let drawn = 0;
  for (const unii of [...usedUnii].sort()) {
    const id = readJson<SubstanceIdentity & { missing?: boolean }>(join(SUPPLY_CACHE, "gsrs", `${unii}.json`));
    if (!id || id.missing) continue;
    const { smiles, ...rest } = id;
    let structure = false;
    const svgFile = join(SVG_DIR, `${unii}.svg`);
    if (existsSync(svgFile)) structure = true;
    else if (smiles && smiles.length <= 600) {
      const mol = RDKit.get_mol(smiles);
      if (mol) {
        try {
          writeFileSync(svgFile, tidySvg(mol.get_svg(280, 200)), "utf8");
          structure = true;
          drawn++;
        } finally {
          mol.delete();
        }
      }
    }
    substances[unii] = { ...rest, structure };
  }
  console.log(`structures: ${drawn} newly drawn`);
  // Drawings of substances no longer in use would still be published: remove them.
  for (const f of readdirSync(SVG_DIR)) {
    if (!substances[f.replace(/\.svg$/, "")]?.structure) rmSync(join(SVG_DIR, f));
  }

  const countries: Record<string, string> = {};
  for (const [iso, name] of reg.countryNames) countries[iso] = name;

  const out: SupplyChainFile = {
    meta: {
      generated: new Date().toISOString().slice(0, 10),
      sources: [
        { name: "FDA Drug Establishments Current Registration Site", url: REGISTRY_URL, retrieved: isoDate(regFile), note: "D-U-N-S → firm and country for every registered site" },
        { name: "FDA NDC unfinished drugs (bulk ingredients)", url: BULK_URL, retrieved: isoDate(bulkFile), note: "companies registered to supply each active ingredient" },
        { name: "openFDA NDC directory", url: "https://open.fda.gov/apis/drug/ndc/", retrieved: isoDate(HARVEST_FILE), note: "products, applications and label set ids per drug" },
        { name: "DailyMed structured product labels", url: "https://dailymed.nlm.nih.gov/dailymed/", retrieved: isoDate(HARVEST_FILE), note: "manufacturing sites, exact active and inactive ingredients" },
        { name: "FDA Global Substance Registration System", url: GSRS_BASE, retrieved: isoDate(join(SUPPLY_CACHE, "gsrs")), note: "what each ingredient is (UNII identity, structure, source material)" },
        { name: "PubChem Methods of Manufacturing", url: "https://pubchem.ncbi.nlm.nih.gov/", retrieved: isoDate(join(SUPPLY_CACHE, "pubchem-mfg")), note: "verbatim process notes (HSDB, Merck Index)" },
      ],
      counts: {
        drugs: Object.keys(drugs).length,
        drugsWithMakers: withMakers,
        drugsWithSuppliers: withSuppliers,
        drugsWithMaterials: Object.values(drugs).filter((d) => d.made.startingMaterials.length > 0).length,
        sites: Object.keys(sites).length,
        substances: Object.keys(substances).length,
        structuresDrawn: Object.values(substances).filter((s) => s.structure).length,
        labelsRead: Object.values(drugs).reduce((a, d) => a + d.fda.labelsRead, 0),
      },
    },
    countries,
    sites,
    substances,
    drugs,
  };
  writeFileSync(OUT, JSON.stringify(out));
  console.log(OUT, out.meta.counts, `${(statSync(OUT).size / 1e6).toFixed(2)} MB`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
