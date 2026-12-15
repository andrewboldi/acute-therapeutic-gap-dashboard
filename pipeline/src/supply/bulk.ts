// FDA NDC "unfinished drugs" file → who is registered to supply each active
// ingredient to the US market.
//
// Source: https://www.accessdata.fda.gov/cder/ndc_unfinished.zip
// (unfinished_product.txt, tab-separated). Companies that make an active
// pharmaceutical ingredient for US drugs list it here as a BULK INGREDIENT
// (e.g. "Heparin Sodium" by Shenzhen Hepalink). Some list the crude, unpurified
// form a step further upstream (e.g. "Crude Heparin" from meat processors).
// "DRUG FOR FURTHER PROCESSING" rows are part-made drugs sold to another
// manufacturer. The listing names the company, not the plant, so its country
// comes from FDA's establishment registry by exact (normalized) name.
import { productMatches } from "./names";

export const BULK_URL = "https://www.accessdata.fda.gov/cder/ndc_unfinished.zip";

export type BulkKind = "active" | "crude" | "further_processing";

export interface BulkListing {
  productNdc: string;
  kind: BulkKind;
  /** as listed, e.g. "Crude Heparin", "heparin sodium" */
  listedName: string;
  /** active substance(s) as listed, e.g. ["HEPARIN SODIUM"] */
  substances: string[];
  supplier: string;
  /** YYYYMMDD; listings with an end date in the past are excluded at parse time */
  startDate: string | null;
}

/** Names that mark an unpurified, upstream form of the ingredient. */
const CRUDE = /\b(crude|unpurified|raw)\b/i;

export function parseBulkListings(text: string, today = new Date()): BulkListing[] {
  const lines = text.split(/\r?\n/);
  const header = (lines[0] ?? "").split("\t").map((h) => h.trim());
  const col = (n: string) => header.indexOf(n);
  const iNdc = col("PRODUCTNDC");
  const iType = col("PRODUCTTYPENAME");
  const iName = col("NONPROPRIETARYNAME");
  const iEnd = col("ENDMARKETINGDATE");
  const iStart = col("STARTMARKETINGDATE");
  const iLab = col("LABELERNAME");
  const iSub = col("SUBSTANCENAME");
  if ([iNdc, iType, iName, iLab, iSub].some((i) => i < 0)) {
    throw new Error(`bulk listings: unexpected header ${header.join("|")}`);
  }
  const todayStr = today.toISOString().slice(0, 10).replace(/-/g, "");
  const out: BulkListing[] = [];
  for (const line of lines.slice(1)) {
    if (!line.trim()) continue;
    const p = line.split("\t");
    const type = (p[iType] ?? "").trim().toUpperCase();
    if (type !== "BULK INGREDIENT" && type !== "DRUG FOR FURTHER PROCESSING") continue;
    const end = iEnd >= 0 ? (p[iEnd] ?? "").trim() : "";
    if (end && end < todayStr) continue;
    const listedName = (p[iName] ?? "").trim();
    const kind: BulkKind =
      type === "DRUG FOR FURTHER PROCESSING" ? "further_processing" : CRUDE.test(listedName) ? "crude" : "active";
    out.push({
      productNdc: (p[iNdc] ?? "").trim(),
      kind,
      listedName,
      substances: (p[iSub] ?? "")
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean),
      supplier: (p[iLab] ?? "").trim(),
      startDate: iStart >= 0 ? (p[iStart] ?? "").trim() || null : null,
    });
  }
  return out;
}

/** Listings whose substance set is exactly this drug (salt-insensitive). */
export function listingsForDrug(listings: BulkListing[], target: string): BulkListing[] {
  return listings.filter((l) =>
    productMatches(
      l.substances.map((s) => ({ substance: s, moiety: null })),
      target,
    ),
  );
}
