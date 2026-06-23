// DailyMed SPL connector → inactive-ingredient (excipient) FALLBACK source.
//
// When openFDA /drug/label.json has NO inactive_ingredient text for a drug, we
// pull the STRUCTURED inactive ingredients straight from DailyMed's SPL XML.
// Unlike openFDA's free-text prose blob, SPL marks each ingredient with a
// classCode — IACT = inactive, ACTIB/ACTIM/ACTIR = active — so we can extract a
// clean, exact list of excipients with their UNII codes and never have to guess
// where the active drug ends and the excipients begin.
//
// ANTI-HALLUCINATION: every name returned here is an <ingredientSubstance><name>
// that physically appears in the fetched SPL XML under an IACT <ingredient>.
// Active ingredients (and the <activeMoiety> names nested inside them) are
// excluded. If DailyMed returns no SPL for the INN, we return [] — the caller
// then simply leaves excipients empty. No ingredient or amount is ever invented.
//
// Caching: the SPL list JSON and each SPL XML body are memoized on disk via
// cache.ts `cached()` (same data/cache dir as the other connectors), so a
// LIMIT=all rebuild hits DailyMed once per drug/SPL and is resumable.
import { XMLParser } from "fast-xml-parser";
import { CACHE_DIR, cached } from "./cache";
import type { Excipient, ExcipientRecord } from "../drugIndex";
import { RETRIEVED_DATE } from "../drugIndex";

const BASE = "https://dailymed.nlm.nih.gov/dailymed/services/v2";
type FetchImpl = typeof fetch;

/** Cache TTL for DailyMed responses (days) — long, the corpus is stable. */
const TTL_DAYS = 30;

/** UNII code system OID used in SPL <code codeSystem="..."> for ingredients. */
const UNII_OID = "2.16.840.1.113883.4.9";

// ---------------------------------------------------------------------------
// SPL list (spls.json?drug_name=)
// ---------------------------------------------------------------------------

export interface SplListEntry {
  setid: string;
  title: string;
  /** Higher = newer revision of the same SPL; used only for logging. */
  spl_version?: number;
  published_date?: string;
}

interface SplListRaw {
  data?: Array<{ setid?: string; title?: string; spl_version?: number; published_date?: string }>;
}

/** URL: list SPLs whose product name matches the INN. */
export function splListUrl(inn: string, pagesize = 10): string {
  const q = encodeURIComponent(inn);
  return `${BASE}/spls.json?drug_name=${q}&pagesize=${pagesize}`;
}

/** URL: the full SPL XML for a setid. This is the human-citable provenance URL. */
export function splXmlUrl(setid: string): string {
  return `${BASE}/spls/${encodeURIComponent(setid)}.xml`;
}

/** Cache key safe for a filename. */
function safeKey(s: string): string {
  return s.replace(/[^a-z0-9]+/gi, "_").toLowerCase();
}

/**
 * Fetch (cached) the SPL list for an INN. Returns [] on any non-OK / network
 * failure (a fallback source must never throw the build), and [] for a genuine
 * empty result — both mean "no DailyMed excipients", which the caller handles
 * identically by leaving excipients empty.
 */
async function fetchSplList(inn: string, fetchImpl: FetchImpl): Promise<SplListEntry[]> {
  const url = splListUrl(inn);
  const raw = await cached<SplListRaw | null>(`dailymed.${safeKey(inn)}.list`, TTL_DAYS, async () => {
    try {
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(25_000) });
      if (!res.ok) return null;
      return (await res.json()) as SplListRaw;
    } catch {
      return null;
    }
  });
  if (!raw?.data) return [];
  const out: SplListEntry[] = [];
  for (const d of raw.data) {
    if (typeof d.setid === "string" && d.setid) {
      out.push({
        setid: d.setid,
        title: (d.title ?? "").trim(),
        spl_version: d.spl_version,
        published_date: d.published_date,
      });
    }
  }
  return out;
}

/**
 * Fetch (cached) one SPL XML body as a string. null on failure/empty so the
 * caller can skip that setid without aborting the whole drug.
 */
async function fetchSplXml(setid: string, fetchImpl: FetchImpl): Promise<string | null> {
  const url = splXmlUrl(setid);
  return cached<string | null>(`dailymed.spl.${safeKey(setid)}.xml`, TTL_DAYS, async () => {
    try {
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(40_000) });
      if (!res.ok) return null;
      const text = await res.text();
      return text.length > 0 ? text : null;
    } catch {
      return null;
    }
  });
}

// ---------------------------------------------------------------------------
// SPL XML parse — IACT (inactive) ingredient names only
// ---------------------------------------------------------------------------

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  // SPL is HL7 v3 namespaced; we don't need namespaces — strip them so element
  // names are plain ("ingredient", "ingredientSubstance", "name").
  removeNSPrefix: true,
  // Keep text + attributes together; default textNodeName is "#text".
});

/** Coerce parser output (object | array | undefined) to an array. */
function asArray<T>(v: T | T[] | undefined): T[] {
  if (v === undefined || v === null) return [];
  return Array.isArray(v) ? v : [v];
}

/** Pull a plain string out of a parsed <name> (which may be string or {#text}). */
function nameText(n: unknown): string | null {
  if (typeof n === "string") return n.trim() || null;
  if (n && typeof n === "object" && "#text" in (n as Record<string, unknown>)) {
    const t = (n as Record<string, unknown>)["#text"];
    if (typeof t === "string") return t.trim() || null;
    if (typeof t === "number") return String(t);
  }
  return null;
}

/** UNII for an <ingredientSubstance> if its <code> uses the UNII code system. */
function uniiOf(sub: Record<string, unknown>): string | null {
  for (const c of asArray(sub["code"] as unknown)) {
    if (c && typeof c === "object") {
      const rec = c as Record<string, unknown>;
      if (rec["@_codeSystem"] === UNII_OID && typeof rec["@_code"] === "string") {
        return rec["@_code"];
      }
    }
  }
  return null;
}

/**
 * Walk the parsed SPL tree and collect distinct INACTIVE-ingredient names.
 *
 * We recurse looking for any object that is an <ingredient> with
 * classCode="IACT". For each, we read its immediate <ingredientSubstance><name>.
 * Active ingredients (classCode ACTIB/ACTIM/ACTIR) are skipped entirely — and
 * because we read only the ingredientSubstance's OWN <name>, the <activeMoiety>
 * names nested under active ingredients are never collected. The recursion does
 * NOT descend into an IACT ingredient's children once captured, so there is no
 * double counting.
 *
 * Returns names in first-seen order with a parallel UNII lookup. We compare
 * names case-insensitively for dedup but preserve the SPL's own casing.
 */
export function parseInactiveIngredients(doc: unknown): { names: string[]; unii: Map<string, string | null> } {
  const names: string[] = [];
  const seen = new Set<string>();
  const unii = new Map<string, string | null>();

  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const x of node) visit(x);
      return;
    }
    if (!node || typeof node !== "object") return;
    const rec = node as Record<string, unknown>;

    // Is THIS object an <ingredient> element? In fast-xml-parser, an <ingredient>
    // shows up as a value under the key "ingredient" on its parent, so we detect
    // it by the presence of classCode + ingredientSubstance on the node itself.
    const cls = rec["@_classCode"];
    if (typeof cls === "string" && "ingredientSubstance" in rec) {
      if (cls === "IACT") {
        for (const sub of asArray(rec["ingredientSubstance"] as unknown)) {
          if (sub && typeof sub === "object") {
            const subRec = sub as Record<string, unknown>;
            const nm = nameText(subRec["name"]);
            if (nm) {
              const norm = nm.toLowerCase();
              if (!seen.has(norm)) {
                seen.add(norm);
                names.push(nm);
                unii.set(nm, uniiOf(subRec));
              }
            }
          }
        }
      }
      // Whether IACT or active (ACTIB/ACTIM/ACTIR), do not recurse into an
      // ingredient's substance — that would reach nested activeMoiety <name>s.
      return;
    }

    // Otherwise recurse into all child values to find nested <ingredient>s.
    for (const k of Object.keys(rec)) {
      if (k.startsWith("@_") || k === "#text") continue;
      visit(rec[k]);
    }
  };

  visit(doc);
  return { names, unii };
}

// ---------------------------------------------------------------------------
// Manufacturer / NDC extraction (best-effort provenance fields)
// ---------------------------------------------------------------------------

const NDC_OID = "2.16.840.1.113883.6.69";

/** First representedOrganization <name> in the SPL (the labeler/author org). */
function firstOrgName(node: unknown): string | null {
  if (Array.isArray(node)) {
    for (const x of node) {
      const r = firstOrgName(x);
      if (r) return r;
    }
    return null;
  }
  if (!node || typeof node !== "object") return null;
  const rec = node as Record<string, unknown>;
  if ("representedOrganization" in rec) {
    for (const org of asArray(rec["representedOrganization"] as unknown)) {
      if (org && typeof org === "object") {
        const nm = nameText((org as Record<string, unknown>)["name"]);
        if (nm) return nm;
      }
    }
  }
  for (const k of Object.keys(rec)) {
    if (k.startsWith("@_") || k === "#text") continue;
    const r = firstOrgName(rec[k]);
    if (r) return r;
  }
  return null;
}

/** First product NDC code (codeSystem 2.16.840.1.113883.6.69) in the SPL. */
function firstProductNdc(node: unknown): string | null {
  if (Array.isArray(node)) {
    for (const x of node) {
      const r = firstProductNdc(x);
      if (r) return r;
    }
    return null;
  }
  if (!node || typeof node !== "object") return null;
  const rec = node as Record<string, unknown>;
  if (rec["@_codeSystem"] === NDC_OID && typeof rec["@_code"] === "string") {
    return rec["@_code"];
  }
  for (const k of Object.keys(rec)) {
    if (k.startsWith("@_") || k === "#text") continue;
    const r = firstProductNdc(rec[k]);
    if (r) return r;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Dosage-form preference (prefer oral solids when discernible from the title)
// ---------------------------------------------------------------------------

/** Heuristic score: prefer oral solid dosage forms (tablet/capsule) by title. */
function dosagePriority(title: string): number {
  const t = title.toUpperCase();
  if (/\b(TABLET|CAPSULE)\b/.test(t)) return 0; // oral solids first
  if (/\b(GRANULE|POWDER|FOR ORAL|ORAL SOLUTION|ORAL SUSPENSION|SOLUTION|SUSPENSION)\b/.test(t)) return 1;
  return 2;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * FALLBACK excipient source: structured inactive ingredients from DailyMed SPL.
 *
 * Lists up to ~10 SPLs for the INN, prefers oral-solid dosage forms, fetches up
 * to `maxSpls` (default 3) SPL XMLs, and returns one ExcipientRecord per SPL
 * that actually lists ≥1 inactive ingredient. Every record carries DailyMed
 * provenance ({ source:"DailyMed SPL", url: the spls/{setid} URL, retrieved }).
 *
 * Returns [] when DailyMed has no SPL (or none with inactive ingredients) for
 * the INN — the caller leaves excipients empty. Never throws.
 */
export async function dailyMedExcipients(
  inn: string,
  fetchImpl: FetchImpl = fetch,
  maxSpls = 3,
): Promise<ExcipientRecord[]> {
  const list = await fetchSplList(inn, fetchImpl);
  if (list.length === 0) return [];

  // Prefer oral-solid dosage forms (stable secondary order by title for
  // determinism), then take the first maxSpls setids.
  const ranked = [...list].sort(
    (a, b) => dosagePriority(a.title) - dosagePriority(b.title) || a.title.localeCompare(b.title),
  );
  const chosen = ranked.slice(0, Math.max(1, maxSpls));

  const records: ExcipientRecord[] = [];
  const seenSetids = new Set<string>();
  for (const spl of chosen) {
    if (seenSetids.has(spl.setid)) continue;
    seenSetids.add(spl.setid);
    const xml = await fetchSplXml(spl.setid, fetchImpl);
    if (!xml) continue;

    const doc = parser.parse(xml) as unknown;
    const { names } = parseInactiveIngredients(doc);
    if (names.length === 0) continue;

    const excipients: Excipient[] = names.map((name) => ({ name, amount: null, quantified: false }));
    records.push({
      product_ndc: firstProductNdc(doc),
      brand_name: spl.title || null,
      manufacturer: firstOrgName(doc),
      raw: names.join("; "),
      excipients,
      source_url: splXmlUrl(spl.setid),
    });
  }
  return records;
}

export const URLS = { splListUrl, splXmlUrl };
export const CACHE = { CACHE_DIR };
