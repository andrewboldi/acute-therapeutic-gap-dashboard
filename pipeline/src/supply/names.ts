// Name normalization for the supply-chain pipeline.
//
// Two jobs:
//  1. Decide whether an FDA-listed product IS the drug a treatment names
//     (e.g. "HEPARIN SODIUM" injection is heparin; "ciprofloxacin and
//     dexamethasone" otic is NOT dexamethasone). Matching is on the set of
//     active moieties with salt/hydrate words removed, so a combination product
//     only matches a combination INN with exactly the same components.
//  2. Normalize company names so a supplier named in one FDA file can be found
//     in FDA's establishment registry (exact match after normalization only:
//     no fuzzy guessing).

/** Salt, counter-ion and hydrate words that do not change which drug a product is. */
const SALT_WORDS = new Set([
  "sodium", "disodium", "trisodium", "potassium", "dipotassium", "calcium", "magnesium",
  "hydrochloride", "dihydrochloride", "hcl", "hydrobromide", "hydroiodide",
  "sulfate", "sulphate", "bisulfate", "hydrogen", "phosphate", "diphosphate",
  "acetate", "diacetate", "citrate", "tartrate", "bitartrate", "maleate", "fumarate",
  "hemifumarate", "succinate", "mesylate", "mesilate", "dimesylate", "besylate", "besilate",
  "tosylate", "bromide", "chloride", "iodide", "nitrate", "lactate", "gluconate",
  "carbonate", "bicarbonate", "oxalate", "malate", "propionate", "dipropionate", "valerate",
  "butyrate", "hemihydrate", "monohydrate", "dihydrate", "trihydrate", "sesquihydrate",
  "pentahydrate", "heptahydrate", "anhydrous", "hyclate", "pamoate", "embonate", "decanoate",
  "palmitate", "saccharate", "aspartate", "xinafoate", "furoate", "edisylate", "napsylate",
  "ethylsuccinate", "estolate", "stearate", "benzoate", "salicylate", "lysine", "meglumine",
  "tromethamine", "arginine", "olamine", "erbumine", "trifenatate", "dimeglumine", "teoclate",
  "camsylate", "esylate", "isethionate", "lactobionate", "mandelate", "methylsulfate", "metilsulfate",
  "glucuronate", "cation", "anion", "ion", "free", "base",
  "acid", "hydrate", "and", "with", "in", "usp", "human", "recombinant",
]);

/** Words that are part of a dosage description, never of the molecule. */
const FORM_WORDS = new Set(["injection", "tablet", "tablets", "capsule", "capsules", "solution", "oral"]);

function tokens(s: string): string[] {
  return s
    .toLowerCase()
    // FDA gives biologics and biosimilars a four-letter suffix (adalimumab-atto); it is the same molecule
    .replace(/\b([a-z][a-z0-9]{4,})-[a-z]{4}\b/g, "$1")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter(Boolean);
}

/** Tokens of a molecule name with salts/hydrates removed (may be empty for pure salts). */
export function coreTokens(name: string): Set<string> {
  return new Set(tokens(name).filter((t) => !SALT_WORDS.has(t) && !FORM_WORDS.has(t)));
}

/** Tokens of a substance name keeping counter-ions (for mineral salts like sodium bicarbonate). */
export function fullTokens(name: string): Set<string> {
  const keep = new Set(["acid"]);
  const drop = new Set(["anhydrous", "monohydrate", "dihydrate", "trihydrate", "hemihydrate",
    "pentahydrate", "heptahydrate", "sesquihydrate", "hydrate", "usp", "and", "with", "in"]);
  return new Set(tokens(name).filter((t) => keep.has(t) || !drop.has(t)));
}

function setEq(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const x of a) if (!b.has(x)) return false;
  return true;
}

function union(sets: Set<string>[]): Set<string> {
  const out = new Set<string>();
  for (const s of sets) for (const x of s) out.add(x);
  return out;
}

export interface ActiveIngredientName {
  /** substance as listed, e.g. "HEPARIN SODIUM" */
  substance: string;
  /** active moiety as listed, e.g. "HEPARIN" (null when the source gives none) */
  moiety: string | null;
}

/**
 * Does a product whose active ingredients are `actives` match the drug `target`
 * (an INN or the curated US name for it)?
 *  - core rule: salt-free token sets equal (heparin sodium == heparin)
 *  - mineral-salt rule: when the target is ONLY salt words (sodium bicarbonate,
 *    potassium chloride), compare full substance names instead.
 */
export function productMatches(actives: ActiveIngredientName[], target: string): boolean {
  if (actives.length === 0) return false;
  const tCore = coreTokens(target);
  if (tCore.size > 0) {
    const pCore = union(actives.map((a) => coreTokens(a.moiety ?? a.substance)));
    if (setEq(tCore, pCore)) return true;
    // Some moieties are reported as the salt-free parent under a different name;
    // fall back to the substance name itself.
    const pCoreSub = union(actives.map((a) => coreTokens(a.substance)));
    return setEq(tCore, pCoreSub);
  }
  const tFull = fullTokens(target);
  const pFull = union(actives.map((a) => fullTokens(a.substance)));
  return tFull.size > 0 && setEq(tFull, pFull);
}

/**
 * Is the target drug one whole active ingredient of this product? Used only for
 * drugs FDA never lists alone (piperacillin comes only with tazobactam).
 */
export function productContains(actives: ActiveIngredientName[], target: string): boolean {
  const tCore = coreTokens(target);
  if (tCore.size === 0) return false;
  return actives.some(
    (a) => setEq(tCore, coreTokens(a.moiety ?? a.substance)) || setEq(tCore, coreTokens(a.substance)),
  );
}

/** Legal-form and filler words dropped when comparing company names. */
const FIRM_STOP = new Set([
  "co", "company", "corp", "corporation", "inc", "incorporated", "llc", "llp", "lp", "ltd",
  "limited", "plc", "pvt", "private", "pte", "pty", "gmbh", "ag", "kg", "sa", "sas", "sarl",
  "spa", "srl", "sl", "slu", "sau", "bv", "nv", "ab", "as", "oy", "kft", "sro", "doo",
  "sp", "z", "o", "oo", "zoo", "the", "of", "and", "a", "s", "p", "de", "cv",
]);

/** Normalize a company name for exact matching across FDA files. */
export function normFirm(name: string): string {
  // Drop dots first so dotted abbreviations collapse: "B.V." → "BV", "S.p.A." → "SpA".
  return tokens(name.replace(/\./g, "").replace(/&/g, " and "))
    .filter((t) => !FIRM_STOP.has(t))
    .join(" ");
}

/** Lowercase, collapse whitespace — the display key for an ingredient name. */
export function ingredientKey(name: string): string {
  return name.toLowerCase().replace(/\s+/g, " ").trim();
}
