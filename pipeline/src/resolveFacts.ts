// Phase 4a — resolve REAL patent/generic facts for the seed drug union, once.
// Loads Orange Book + Purple Book a single time, queries openFDA per drug, runs
// G(d) under both toggle states, and writes data/cache/drug-facts.json. The
// Phase-4 research agents consume this so they never re-fetch or guess §4 facts.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Modality } from "@acute/shared";
import { CACHE_DIR, UNVERIFIABLE, type Unverifiable, isUnverifiable } from "./connectors/cache";
import { countMarketedGenerics, firstAndaApprovalDate, inShortage, marketedSponsors } from "./connectors/openFda";
import { type OrangeBookData, loadOrangeBook, tCliff } from "./connectors/orangeBook";
import { type PurpleBookData, biologicStatus, loadPurpleBook } from "./connectors/purpleBook";
import { type DrugFacts, G } from "./engines/genericAvailability";

interface DrugSpec {
  inn: string;
  modality: Modality;
  purpleName?: string; // Purple Book proper name if different from inn
}

// Off-patent biologics whose multiple marketed makers are INDEPENDENT originators
// (pre-biosimilar-era), NOT 351(k) biosimilars — so multi-source ≈ generic. This
// allowlist prevents flagging biosimilar-competition drugs (filgrastim, etc.),
// which the biosimilar toggle must still gate. Membership requires ≥2 marketed
// sponsors confirmed live (data-checked), not assumed.
const MULTI_SOURCE_BIOLOGICS = new Set([
  "insulin human",
  "insulin",
  "insulin regular",
  "insulin nph",
  "insulin isophane",
]);

// Union of drugs across the 12-stratum seed (frontier + candidate generics).
const SEED_DRUGS: DrugSpec[] = [
  // anaphylaxis / opioid OD
  { inn: "epinephrine", modality: "small_molecule" },
  { inn: "naloxone", modality: "small_molecule" },
  { inn: "nalmefene", modality: "small_molecule" },
  // stroke / STEMI / PE thrombolytics + antiplatelets
  { inn: "alteplase", modality: "biologic" },
  { inn: "tenecteplase", modality: "biologic" },
  { inn: "ticagrelor", modality: "small_molecule" },
  { inn: "prasugrel", modality: "small_molecule" },
  { inn: "clopidogrel", modality: "small_molecule" },
  { inn: "heparin", modality: "small_molecule" },
  // status epilepticus
  { inn: "levetiracetam", modality: "small_molecule" },
  { inn: "valproate sodium", modality: "small_molecule" },
  { inn: "fosphenytoin sodium", modality: "small_molecule" },
  { inn: "lorazepam", modality: "small_molecule" },
  // meningitis / sepsis / febrile neutropenia
  { inn: "ceftriaxone sodium", modality: "small_molecule" },
  { inn: "vancomycin hydrochloride", modality: "small_molecule" },
  { inn: "dexamethasone", modality: "small_molecule" },
  { inn: "cefepime hydrochloride", modality: "small_molecule" },
  { inn: "meropenem", modality: "small_molecule" },
  { inn: "norepinephrine bitartrate", modality: "small_molecule" },
  { inn: "filgrastim", modality: "biologic" },
  { inn: "pegfilgrastim", modality: "biologic" },
  // anticoagulant reversal
  { inn: "andexanet alfa", modality: "biologic" },
  { inn: "idarucizumab", modality: "biologic" },
  // tumor lysis syndrome
  { inn: "rasburicase", modality: "biologic" },
  { inn: "allopurinol", modality: "small_molecule" },
  // chemo-induced N/V
  { inn: "ondansetron hydrochloride", modality: "small_molecule" },
  { inn: "palonosetron hydrochloride", modality: "small_molecule" },
  { inn: "fosaprepitant dimeglumine", modality: "small_molecule" },
  { inn: "olanzapine", modality: "small_molecule" },
  // postpartum hemorrhage
  { inn: "oxytocin", modality: "small_molecule" },
  { inn: "tranexamic acid", modality: "small_molecule" },
  { inn: "misoprostol", modality: "small_molecule" },

  // ── expansion: common acute meds (for shortage detail + §4 facts) ──
  // cardiac / resp
  { inn: "furosemide", modality: "small_molecule" },
  { inn: "bumetanide", modality: "small_molecule" },
  { inn: "nitroglycerin", modality: "small_molecule" },
  { inn: "metoprolol tartrate", modality: "small_molecule" },
  { inn: "diltiazem hydrochloride", modality: "small_molecule" },
  { inn: "digoxin", modality: "small_molecule" },
  { inn: "adenosine", modality: "small_molecule" },
  { inn: "atropine sulfate", modality: "small_molecule" },
  { inn: "amiodarone hydrochloride", modality: "small_molecule" },
  { inn: "dobutamine", modality: "small_molecule" },
  { inn: "milrinone", modality: "small_molecule" },
  { inn: "esmolol hydrochloride", modality: "small_molecule" },
  { inn: "labetalol hydrochloride", modality: "small_molecule" },
  { inn: "nicardipine hydrochloride", modality: "small_molecule" },
  { inn: "nitroprusside sodium", modality: "small_molecule" },
  { inn: "hydralazine hydrochloride", modality: "small_molecule" },
  { inn: "albuterol sulfate", modality: "small_molecule" },
  { inn: "ipratropium bromide", modality: "small_molecule" },
  { inn: "methylprednisolone sodium succinate", modality: "small_molecule" },
  { inn: "prednisone", modality: "small_molecule" },
  { inn: "magnesium sulfate", modality: "small_molecule" },
  { inn: "azithromycin", modality: "small_molecule" },
  // neuro
  { inn: "nimodipine", modality: "small_molecule" },
  { inn: "mannitol", modality: "small_molecule" },
  { inn: "sumatriptan succinate", modality: "small_molecule" },
  { inn: "prochlorperazine", modality: "small_molecule" },
  { inn: "metoclopramide hydrochloride", modality: "small_molecule" },
  // GI / hepatic / tox
  { inn: "pantoprazole sodium", modality: "small_molecule" },
  { inn: "octreotide acetate", modality: "small_molecule" },
  { inn: "lactulose", modality: "small_molecule" },
  { inn: "rifaximin", modality: "small_molecule" },
  { inn: "acetylcysteine", modality: "small_molecule" },
  { inn: "fomepizole", modality: "small_molecule" },
  { inn: "flumazenil", modality: "small_molecule" },
  // endocrine / metabolic
  { inn: "insulin human", modality: "biologic" },
  { inn: "potassium chloride", modality: "small_molecule" },
  { inn: "sodium bicarbonate", modality: "small_molecule" },
  { inn: "calcium gluconate", modality: "small_molecule" },
  { inn: "hydrocortisone sodium succinate", modality: "small_molecule" },
  { inn: "methimazole", modality: "small_molecule" },
  { inn: "propranolol hydrochloride", modality: "small_molecule" },
  { inn: "glucagon", modality: "small_molecule" },
  // infectious / heme-onc
  { inn: "clindamycin", modality: "small_molecule" },
  { inn: "gentamicin sulfate", modality: "small_molecule" },
  { inn: "piperacillin", modality: "small_molecule" },
  { inn: "hydroxyurea", modality: "small_molecule" },
  { inn: "zoledronic acid", modality: "small_molecule" },
];

export interface ResolvedFacts {
  inn: string;
  modality: Modality;
  tCliff: string | Unverifiable;
  tCliffBlockers?: { type: string; no: string; expiry: string }[];
  nGen: number | Unverifiable;
  exclusivityExpiry?: string | Unverifiable;
  biosimilarsMarketed?: number | Unverifiable;
  multi_source?: boolean;
  multi_source_count?: number;
  multi_source_source?: string;
  first_generic_date?: string; // ISO yyyy-mm-dd of earliest ANDA ORIG approval (openFDA)
  first_generic_source?: string;
  shortage: boolean | Unverifiable;
  shortage_since?: string;
  shortage_note?: string;
  generic_available_strict: boolean | null;
  generic_available_biosim: boolean | null;
  source: { openfda: string; patent: string };
}

async function resolveDrug(
  spec: DrugSpec,
  ob: OrangeBookData | Unverifiable,
  pb: PurpleBookData | Unverifiable,
  now: Date,
): Promise<ResolvedFacts> {
  const shortageR = await inShortage(spec.inn);
  const shortage = isUnverifiable(shortageR) ? UNVERIFIABLE : shortageR.shortage;
  const shortage_since = isUnverifiable(shortageR) ? undefined : shortageR.since;
  const shortage_note = isUnverifiable(shortageR) ? undefined : shortageR.note;
  const isBio = spec.modality === "biologic";

  let facts: DrugFacts;
  let extra: Partial<ResolvedFacts> = {};

  if (isBio) {
    const bs = isUnverifiable(pb) ? UNVERIFIABLE : biologicStatus(pb, spec.purpleName ?? spec.inn);
    const exclusivityExpiry = isUnverifiable(bs)
      ? UNVERIFIABLE
      : (bs.exclusivity_expiry ?? UNVERIFIABLE);
    const biosimilarsMarketed = isUnverifiable(bs) ? UNVERIFIABLE : bs.biosimilars_marketed;
    const sponsorsR = await marketedSponsors(spec.inn);
    const multi_source =
      MULTI_SOURCE_BIOLOGICS.has(spec.inn.toLowerCase()) &&
      !isUnverifiable(sponsorsR) &&
      sponsorsR.count >= 2;
    extra = {
      exclusivityExpiry,
      biosimilarsMarketed,
      multi_source,
      multi_source_count: isUnverifiable(sponsorsR) ? undefined : sponsorsR.count,
      multi_source_source: isUnverifiable(sponsorsR) ? undefined : sponsorsR.source,
    };
    facts = {
      inn: spec.inn,
      modality: spec.modality,
      exclusivityExpiry,
      biosimilarsMarketed,
      multiSource: multi_source,
      shortage,
    };
  } else {
    const tc = isUnverifiable(ob) ? UNVERIFIABLE : tCliff(ob, spec.inn);
    const ngR = await countMarketedGenerics(spec.inn);
    const fgR = await firstAndaApprovalDate(spec.inn);
    const tCliffVal = isUnverifiable(tc) ? UNVERIFIABLE : tc.date;
    const nGen = isUnverifiable(ngR) ? UNVERIFIABLE : ngR.n;
    // Anti-hallucination: only record a date openFDA actually carries; date:null
    // (no approved ANDA on record) and UNVERIFIABLE both leave it undefined.
    const first_generic_date = !isUnverifiable(fgR) && fgR.date ? fgR.date : undefined;
    extra = {
      tCliffBlockers: isUnverifiable(tc)
        ? []
        : tc.blockers.map((b) => ({ type: b.type, no: b.no, expiry: b.expiry })),
      first_generic_date,
      first_generic_source: isUnverifiable(fgR) ? undefined : fgR.source,
    };
    facts = { inn: spec.inn, modality: spec.modality, tCliff: tCliffVal, nGen, shortage };
  }

  const strict = G(facts, { treatBiosimilarsAsGeneric: false, now });
  const biosim = G(facts, { treatBiosimilarsAsGeneric: true, now });

  return {
    inn: spec.inn,
    modality: spec.modality,
    tCliff: facts.tCliff ?? UNVERIFIABLE,
    nGen: facts.nGen ?? UNVERIFIABLE,
    shortage,
    shortage_since,
    shortage_note,
    generic_available_strict: strict.available,
    generic_available_biosim: biosim.available,
    source: {
      openfda: "https://api.fda.gov/drug/{shortages,drugsfda}",
      patent: isBio ? "purple_book" : "orange_book",
    },
    ...extra,
  };
}

async function main(): Promise<void> {
  const retrieved = new Date().toISOString().slice(0, 10);
  const now = new Date();
  console.log("Loading Orange Book + Purple Book (once)…");
  const [ob, pb] = await Promise.all([loadOrangeBook(retrieved), loadPurpleBook(retrieved)]);
  console.log(`  Orange Book: ${isUnverifiable(ob) ? "UNVERIFIABLE" : `${ob.byIngredient.size} ingredients`}`);
  console.log(`  Purple Book: ${isUnverifiable(pb) ? "UNVERIFIABLE" : `${pb.rows.length} rows`}`);

  const out: Record<string, ResolvedFacts> = {};
  for (const spec of SEED_DRUGS) {
    const r = await resolveDrug(spec, ob, pb, now);
    out[spec.inn] = r;
    const cliff = isUnverifiable(r.tCliff) ? "—" : r.tCliff;
    const excl = r.exclusivityExpiry ? (isUnverifiable(r.exclusivityExpiry) ? "—" : r.exclusivityExpiry) : "";
    const gen = r.generic_available_strict === null ? "?" : r.generic_available_strict ? "GENERIC" : "no";
    const fgd = r.first_generic_date ? ` gen-since=${r.first_generic_date.slice(0, 4)}` : "";
    const bio = r.modality === "biologic" ? ` biosim=${r.biosimilarsMarketed ?? "?"} strict=${gen} toggle=${r.generic_available_biosim}` : ` nGen=${r.nGen} cliff=${cliff} ${gen}${fgd}`;
    console.log(`  ${spec.inn.padEnd(28)} ${r.modality.padEnd(15)}${bio}${excl ? ` excl=${excl}` : ""}${r.shortage === true ? " [SHORTAGE]" : ""}`);
  }

  const dataDir = join(process.cwd(), "data");
  if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });
  const file = join(dataDir, "drug-facts.json");
  writeFileSync(file, JSON.stringify({ retrieved, drugs: out }, null, 2));
  console.log(`\nWrote ${Object.keys(out).length} drugs → ${file}`);
}

if (process.argv[1]?.endsWith("resolveFacts.ts")) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
