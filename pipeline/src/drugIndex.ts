// Drug Encyclopedia DATA foundation (bd: generics_therapeutic_dashboard-une).
//
// This module defines the SOURCED drug-index shape (DrugIndexEntry) and the
// per-source fetchers used by buildDrugIndex.ts. Every fact written here is
// fetched from a public authority (PubChem PUG-REST or openFDA) and carries a
// provenance stamp. NOTHING is invented: if a source returns no data, the
// corresponding field is null/empty and the absence is recorded. A guessed
// SMILES / brand / manufacturer / excipient is a FATAL project error.
//
// Sources:
//   - chemical structure: PubChem PUG-REST compound/name/{INN}/property/...
//   - brand/trade names:  openFDA /drug/ndc.json + /drug/label.json (openfda.brand_name)
//   - excipients:         openFDA /drug/label.json inactive_ingredient (free text)

export const RETRIEVED_DATE = "2026-06-23"; // today; stamped on every sourced block

// ---------------------------------------------------------------------------
// Shape
// ---------------------------------------------------------------------------

/** One sourced block's provenance. retrieved is the date we queried (today). */
export interface Provenance {
  source: string; // human label, e.g. "PubChem PUG-REST", "openFDA /drug/ndc.json"
  url: string; // exact query URL hit
  retrieved: string; // ISO date, RETRIEVED_DATE
}

/**
 * Canonical chemical structure for a small molecule, from PubChem.
 * For biologics / large molecules / cell-gene products with no small-molecule
 * structure, the whole `structure` field on the entry is null (see entry).
 */
export interface ChemStructure {
  pubchem_cid: number | null; // PubChem Compound ID of the matched record
  smiles: string | null; // canonical/connectivity SMILES as returned by PubChem
  inchi: string | null;
  inchikey: string | null;
  /** PubChem's own title/synonym for the matched CID — used to cross-check the
   *  hit is the right compound (name match). null if not separately fetched. */
  matched_name: string | null;
  provenance: Provenance;
}

/** A distinct (brand_name, manufacturer) pairing for the INN. */
export interface BrandName {
  brand_name: string;
  /** labeler_name (from /drug/ndc) or manufacturer_name (from /drug/label). */
  manufacturer: string | null;
}

/** A single sourced excipient (inactive ingredient). */
export interface Excipient {
  name: string; // ingredient name as listed by the source
  /** Amount/strength string IF the source states one. Inactive ingredients are
   *  almost always listed WITHOUT an amount, so this is usually null. */
  amount: string | null;
  /** true only when the source gave a quantity for this ingredient. */
  quantified: boolean;
}

/** The excipient list as it appeared on ONE specific labeled product. */
export interface ExcipientRecord {
  /** product_ndc the inactive_ingredient list was read from (provenance). */
  product_ndc: string | null;
  brand_name: string | null;
  manufacturer: string | null;
  /** raw inactive_ingredient text exactly as the source returned it (audit trail). */
  raw: string;
  excipients: Excipient[];
  /** Exact source URL this single record was read from. Set for DailyMed SPL
   *  records (the per-product spls/{setid} URL); omitted for openFDA records,
   *  whose shared query URL lives on the entry's excipients_provenance. */
  source_url?: string;
}

export type Modality = "small_molecule" | "biologic" | "cell_gene" | "device_combo" | string;

export interface DrugIndexEntry {
  inn: string; // key — lowercase INN exactly as referenced in the TCRs
  rxnorm_id: string | null; // only if present in the TCR drug records
  unii: string | null; // only if present in the TCR drug records
  modality: Modality | null; // from the TCR drug's `modality`
  ref_count: number; // how many TCR drug-records reference this INN (popularity)

  /** Small-molecule structure from PubChem, or null for biologics/large
   *  molecules with no small-molecule structure (modality records the reason). */
  structure: ChemStructure | null;

  /** Distinct brand/trade names by manufacturer, from openFDA. */
  brands: BrandName[];
  brands_provenance: Provenance | null;

  /** Inactive ingredients / excipients, per sourced product. */
  excipient_records: ExcipientRecord[];
  excipients_provenance: Provenance | null;

  /** Per-field sourcing notes — what could NOT be sourced and why. */
  notes: string[];
}

// ---------------------------------------------------------------------------
// PubChem — chemical structure
// ---------------------------------------------------------------------------

const PUBCHEM_BASE = "https://pubchem.ncbi.nlm.nih.gov/rest/pug";

export interface PubChemRaw {
  PropertyTable?: { Properties?: Array<Record<string, unknown>> };
  Fault?: { Code?: string; Message?: string };
}

/** Build the PubChem property URL for an INN. */
export function pubchemPropertyUrl(inn: string): string {
  // Request both the legacy CanonicalSMILES and the current ConnectivitySMILES
  // name so the script is robust to PubChem's field rename; InChI + InChIKey too.
  const enc = encodeURIComponent(inn);
  return `${PUBCHEM_BASE}/compound/name/${enc}/property/ConnectivitySMILES,CanonicalSMILES,InChI,InChIKey/JSON`;
}

/** PubChem title (synonym) URL for a CID — used to cross-check the name match. */
export function pubchemTitleUrl(cid: number): string {
  return `${PUBCHEM_BASE}/compound/cid/${cid}/property/Title/JSON`;
}

/**
 * Parse a PubChem property response into a ChemStructure, or null when PubChem
 * found no compound (biologic / unknown name → PUGREST.NotFound). matchedName
 * is the PubChem Title for the CID (fetched separately) for name cross-check.
 */
export function parsePubChem(
  raw: PubChemRaw,
  url: string,
  matchedName: string | null,
): ChemStructure | null {
  if (raw?.Fault) return null; // e.g. PUGREST.NotFound — no small-molecule structure
  const p = raw?.PropertyTable?.Properties?.[0];
  if (!p) return null;
  const cidRaw = p["CID"];
  const cid = typeof cidRaw === "number" ? cidRaw : null;
  // PubChem renamed CanonicalSMILES → ConnectivitySMILES; accept either.
  const smiles =
    (typeof p["ConnectivitySMILES"] === "string" && (p["ConnectivitySMILES"] as string)) ||
    (typeof p["CanonicalSMILES"] === "string" && (p["CanonicalSMILES"] as string)) ||
    null;
  const inchi = typeof p["InChI"] === "string" ? (p["InChI"] as string) : null;
  const inchikey = typeof p["InChIKey"] === "string" ? (p["InChIKey"] as string) : null;
  if (!smiles && !inchi && !inchikey) return null; // nothing usable
  return {
    pubchem_cid: cid,
    smiles,
    inchi,
    inchikey,
    matched_name: matchedName,
    provenance: { source: "PubChem PUG-REST", url, retrieved: RETRIEVED_DATE },
  };
}

// ---------------------------------------------------------------------------
// openFDA — brand/trade names
// ---------------------------------------------------------------------------

const OPENFDA_BASE = "https://api.fda.gov";

export interface OpenFdaNdcRaw {
  results?: Array<{
    product_ndc?: string;
    brand_name?: string;
    generic_name?: string;
    labeler_name?: string;
    openfda?: { manufacturer_name?: string[] };
  }>;
  error?: { code?: string };
}

export function ndcUrl(inn: string, limit = 100): string {
  const q = encodeURIComponent(`generic_name:"${inn}"`);
  return `${OPENFDA_BASE}/drug/ndc.json?search=${q}&limit=${limit}`;
}

/** Distinct (brand_name, labeler/manufacturer) pairs from an NDC response. */
export function parseBrands(raw: OpenFdaNdcRaw): BrandName[] {
  const seen = new Map<string, BrandName>();
  for (const r of raw?.results ?? []) {
    const brand = (r.brand_name ?? "").trim();
    if (!brand) continue;
    const mfr = (r.labeler_name ?? r.openfda?.manufacturer_name?.[0] ?? "").trim() || null;
    const key = `${brand.toLowerCase()}|${(mfr ?? "").toLowerCase()}`;
    if (!seen.has(key)) seen.set(key, { brand_name: brand, manufacturer: mfr });
  }
  // Stable order: brand then manufacturer.
  return [...seen.values()].sort(
    (a, b) =>
      a.brand_name.localeCompare(b.brand_name) ||
      (a.manufacturer ?? "").localeCompare(b.manufacturer ?? ""),
  );
}

// ---------------------------------------------------------------------------
// openFDA — inactive ingredients / excipients (label)
// ---------------------------------------------------------------------------

export interface OpenFdaLabelRaw {
  results?: Array<{
    inactive_ingredient?: string[];
    openfda?: {
      brand_name?: string[];
      manufacturer_name?: string[];
      product_ndc?: string[];
      generic_name?: string[];
    };
  }>;
  error?: { code?: string };
}

export function labelUrl(inn: string, limit = 5): string {
  const q = encodeURIComponent(`openfda.generic_name:"${inn}"`);
  return `${OPENFDA_BASE}/drug/label.json?search=${q}&limit=${limit}`;
}

/**
 * Split an openFDA inactive_ingredient free-text blob into individual excipient
 * names. The SPL field is prose (e.g. "... contain lactose monohydrate,
 * magnesium stearate, starch and compressible sugar."). We split conservatively
 * on commas / semicolons / " and " and strip an obvious lead-in clause, but we
 * NEVER invent an amount: inactive ingredients are listed without quantities, so
 * quantified is always false here. The full raw string is preserved on the
 * record for audit, so a downstream consumer can always re-derive from source.
 */
export function splitExcipients(rawText: string): Excipient[] {
  let text = rawText.trim();
  // Drop a leading "INACTIVE INGREDIENT(S)" header if present.
  text = text.replace(/^inactive ingredients?\b[:\s]*/i, "");
  // Cut a common lead-in clause "... contain(s)/include(s):" to start at the list.
  const m = text.match(/\b(?:contains?|contain|includes?|include)\b[:\s]+/i);
  if (m && m.index !== undefined) text = text.slice(m.index + m[0].length);
  // Stop at the first sentence boundary that begins descriptive prose after the
  // list (heuristic: a period followed by a capitalized word that is not a
  // continuation). Keep it simple — split the whole remaining string on
  // separators and filter to plausible ingredient tokens.
  const parts = text
    .split(/[;,]|\band\b|\.\s+(?=[A-Z])/i)
    .map((s) => s.replace(/[.\s]+$/g, "").trim())
    .filter(Boolean);
  const out: Excipient[] = [];
  const seen = new Set<string>();
  for (const raw of parts) {
    // Reject tokens that are clearly prose, not an ingredient: too long, or
    // contain sentence-like verbs. Excipient names are short noun phrases.
    const tok = raw.replace(/\s+/g, " ").trim();
    if (!tok) continue;
    if (tok.length > 80) continue; // a long clause is description, not a name
    if (/\b(is|are|was|were|may|should|the molecular|molecular formula|insoluble|soluble|stable|powder|designated)\b/i.test(tok))
      continue;
    const norm = tok.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    out.push({ name: tok, amount: null, quantified: false });
  }
  return out;
}

/** Build ExcipientRecords (one per labeled product that lists excipients). */
export function parseExcipients(raw: OpenFdaLabelRaw): ExcipientRecord[] {
  const records: ExcipientRecord[] = [];
  for (const r of raw?.results ?? []) {
    const blobs = r.inactive_ingredient ?? [];
    if (blobs.length === 0) continue;
    const rawText = blobs.join(" ");
    const excipients = splitExcipients(rawText);
    if (excipients.length === 0) continue;
    records.push({
      product_ndc: r.openfda?.product_ndc?.[0] ?? null,
      brand_name: r.openfda?.brand_name?.[0] ?? null,
      manufacturer: r.openfda?.manufacturer_name?.[0] ?? null,
      raw: rawText,
      excipients,
    });
  }
  return records;
}

export const URLS = { ndcUrl, labelUrl, pubchemPropertyUrl, pubchemTitleUrl };
