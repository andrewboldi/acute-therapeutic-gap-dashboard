// How a drug's active ingredient is made — from two citable sources:
//
//  1. PubChem "Methods of Manufacturing" (PUG-View, mostly from NLM's
//     Hazardous Substances Data Bank and the Merck Index): short process notes
//     ("Reaction of pyrocatechol with chloroacetyl chloride, followed by …") or
//     the patent that first described the synthesis.
//  2. FDA label DESCRIPTION statements of biological source / production
//     system ("produced by recombinant DNA technology utilizing … Escherichia
//     coli", "derived from porcine intestinal mucosa").
//
// Both are kept as verbatim text with their source. Nothing is paraphrased here.

export interface MfgNote {
  text: string;
  source: string; // e.g. "Hazardous Substances Data Bank (HSDB)"
  url: string | null;
}

export interface PatentRef {
  number: string; // e.g. "US3007923"
  url: string; // Google Patents
}

export function pubchemMfgUrl(cid: number): string {
  return `https://pubchem.ncbi.nlm.nih.gov/rest/pug_view/data/compound/${cid}/JSON?heading=Methods+of+Manufacturing`;
}

export function pubchemPageUrl(cid: number): string {
  return `https://pubchem.ncbi.nlm.nih.gov/compound/${cid}#section=Methods-of-Manufacturing`;
}

type J = Record<string, unknown>;

/** Extract the manufacturing notes (with their reference) from a PUG-View response. */
export function parsePubchemMfg(json: unknown): MfgNote[] {
  const rec = (json as J | null)?.["Record"] as J | undefined;
  if (!rec) return [];
  const refs = new Map<number, { source: string; url: string | null }>();
  for (const r of (rec["Reference"] as J[] | undefined) ?? []) {
    const n = r["ReferenceNumber"];
    if (typeof n === "number") {
      refs.set(n, {
        source: String(r["SourceName"] ?? "PubChem"),
        url: typeof r["URL"] === "string" ? (r["URL"] as string) : null,
      });
    }
  }
  const out: MfgNote[] = [];
  const seen = new Set<string>();
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== "object") return;
    const n = node as J;
    const info = n["Information"] as J[] | undefined;
    for (const i of info ?? []) {
      const swm = ((i["Value"] as J | undefined)?.["StringWithMarkup"] as J[] | undefined) ?? [];
      const ref = typeof i["ReferenceNumber"] === "number" ? refs.get(i["ReferenceNumber"] as number) : undefined;
      for (const s of swm) {
        const text = String(s["String"] ?? "")
          .replace(/\s+/g, " ")
          .trim();
        if (!text || seen.has(text)) continue;
        seen.add(text);
        out.push({ text, source: ref?.source ?? "PubChem", url: ref?.url ?? null });
      }
    }
    for (const v of Object.values(n)) if (typeof v === "object") walk(v);
  };
  walk(rec["Section"]);
  return out;
}

/** Patent numbers cited in manufacturing notes ("US 3007923", "EP 126587", "DE 1113690", "WO 0147919"). */
export function patentRefs(text: string): PatentRef[] {
  const out: PatentRef[] = [];
  const seen = new Set<string>();
  const re =
    /\b(US|EP|DE|GB|FR|JP|WO|CH|BE|NL|ES|United States of America patent|European Patent Office patent|World Intellectual Property Organization patent|Germany patent|Britain patent|Japan patent|France patent)\s*(?:Pat(?:ent)?\.?\s*)?(?:No\.?\s*)?([0-9][0-9,]{4,})/g;
  const cc: Record<string, string> = {
    "United States of America patent": "US",
    "European Patent Office patent": "EP",
    "World Intellectual Property Organization patent": "WO",
    "Germany patent": "DE",
    "Britain patent": "GB",
    "Japan patent": "JP",
    "France patent": "FR",
  };
  for (const m of text.matchAll(re)) {
    const country = cc[m[1]!] ?? m[1]!;
    const num = m[2]!.replace(/,/g, "");
    const number = `${country}${num}`;
    if (seen.has(number)) continue;
    seen.add(number);
    out.push({ number, url: `https://patents.google.com/patent/${number}` });
  }
  return out;
}

/** A note that only cites where the synthesis was published, with no process detail. */
export function isCitationOnly(text: string): boolean {
  const t = text.replace(/\s+/g, " ").trim();
  return /^(preparation|prepn|synthesis)\s*:/i.test(t) && !/\b(react|condens|hydrolys|ferment|extract|from|with)\b/i.test(t.replace(/^[^:]+:/, ""));
}

const SOURCE_WORDS =
  /\b(recombinant DNA|produced (?:by|in|from|using)|derived from|obtained from|isolated from|extracted from|purified from|prepared from|expressed in|secreted (?:by|from|into)|fermentation|cell line|Chinese [Hh]amster [Oo]vary|CHO cells?|Escherichia coli|E\. ?coli|Saccharomyces|Pichia|yeast|Streptomyces|Penicillium|Cephalosporium|Acremonium|Micromonospora|Amycolatopsis|Bacillus|porcine|bovine|ovine|equine|human plasma|pooled (?:human )?plasma|intestinal mucosa|semi-?synthetic|murine|hybridoma|transgenic)\b/;

/**
 * Sentences of an FDA label DESCRIPTION that state what the drug is produced
 * from or in. Returned verbatim (whitespace-collapsed).
 */
/** Two label sentences that differ only in case, punctuation or a plural "s" say the same thing. */
export function sameStatement(a: string, b: string): boolean {
  const norm = (t: string) =>
    t
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .split(" ")
      .map((w) => w.replace(/s$/, ""))
      .join(" ");
  return norm(a) === norm(b);
}

export function sourceStatements(description: string, max = 2): string[] {
  const text = description
    .replace(/^\s*\d*\s*DESCRIPTION\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
  // Split on sentence ends that are followed by a capital letter / digit.
  const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z0-9(])/);
  const out: string[] = [];
  for (const raw of sentences) {
    // Figure captions ("Structure of heparin sodium (representative subunits):") run into the next sentence.
    const s = raw.replace(/^Structure of [^:]{1,120}:\s*/i, "");
    if (s.length < 25 || s.length > 600) continue;
    if (!SOURCE_WORDS.test(s)) continue;
    if (out.includes(s)) continue;
    out.push(s);
    if (out.length >= max) break;
  }
  return out;
}
