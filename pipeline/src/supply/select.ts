// Pick which FDA labels to read for a drug.
//
// A common generic can have hundreds of labels, most of them repackagers and
// relabelers whose label lists only their own packing site. Each FDA
// application (NDA/ANDA/BLA) is one company's approved product, so one label
// per application, from the original packager, finds each real manufacturer.
// Products without an application (OTC monograph, unapproved) are grouped by
// company instead.
import { normFirm, productContains, productMatches } from "./names";

export interface NdcProduct {
  product_ndc: string;
  generic_name: string | null;
  brand_name: string | null;
  labeler_name: string;
  active_ingredients: { name: string; strength?: string }[];
  application_number: string | null;
  marketing_category: string | null;
  marketing_start_date: string | null;
  dosage_form: string | null;
  route: string[];
  product_type: string | null;
  finished: boolean | null;
  spl_set_id: string | null;
  original_packager: boolean | null;
}

export interface SelectOpts {
  target: string;
  form?: string;
  acceptAll?: boolean;
  /** match products that contain the drug among other actives */
  contains?: boolean;
  cap: number;
}

export interface Selection {
  matchedProducts: number;
  applications: number; // distinct NDA/ANDA/BLA among matched products
  companies: number; // distinct labelers among matched products
  groups: number;
  setids: string[];
  /** "combination": FDA lists the drug only inside combination products */
  mode: "exact" | "combination";
}

const APPROVED = /^(NDA|ANDA|BLA)\d/i;

export function matchesProduct(
  p: NdcProduct,
  o: Pick<SelectOpts, "target" | "form" | "acceptAll" | "contains">,
): boolean {
  if (p.finished === false) return false;
  if (o.form && !(p.dosage_form ?? "").toUpperCase().includes(o.form.toUpperCase())) return false;
  if (o.acceptAll) return true;
  // Kits (a vial plus its diluent) list no actives of their own; their generic name says what they are.
  const actives =
    p.active_ingredients.length > 0
      ? p.active_ingredients.map((a) => ({ substance: a.name, moiety: null }))
      : (p.generic_name ?? "")
          .split(/,\s*(?:and\s+)?|\s+and\s+/i)
          .map((n) => n.trim())
          .filter(Boolean)
          .map((n) => ({ substance: n, moiety: null }));
  return o.contains ? productContains(actives, o.target) : productMatches(actives, o.target);
}

export function selectLabels(products: NdcProduct[], o: SelectOpts): Selection {
  let mode: Selection["mode"] = "exact";
  let matched = products.filter((p) => matchesProduct(p, o));
  if (matched.length === 0 && !o.acceptAll) {
    matched = products.filter((p) => matchesProduct(p, { ...o, contains: true }));
    if (matched.length > 0) mode = "combination";
  }
  const groups = new Map<string, NdcProduct[]>();
  for (const p of matched) {
    const app = p.application_number?.toUpperCase() ?? "";
    const key = APPROVED.test(app) ? app : `company:${normFirm(p.labeler_name)}`;
    const g = groups.get(key) ?? [];
    g.push(p);
    groups.set(key, g);
  }
  // Approved applications first, then by how many products the group has.
  const ordered = [...groups.entries()].sort((a, b) => {
    const ap = Number(APPROVED.test(b[0])) - Number(APPROVED.test(a[0]));
    return ap !== 0 ? ap : b[1].length - a[1].length || a[0].localeCompare(b[0]);
  });
  const setids: string[] = [];
  for (const [, g] of ordered) {
    if (setids.length >= o.cap) break;
    // Original packager first (a repackager's label names only its own site),
    // then the earliest-marketed product of the group.
    const best = [...g]
      .filter((p) => p.spl_set_id)
      .sort(
        (a, b) =>
          Number(b.original_packager === true) - Number(a.original_packager === true) ||
          (a.marketing_start_date ?? "99999999").localeCompare(b.marketing_start_date ?? "99999999"),
      )[0];
    if (!best?.spl_set_id) continue;
    if (best.original_packager === false && g.every((p) => p.original_packager === false)) continue;
    if (!setids.includes(best.spl_set_id)) setids.push(best.spl_set_id);
  }
  const apps = new Set(matched.map((p) => p.application_number?.toUpperCase() ?? "").filter((a) => APPROVED.test(a)));
  return {
    matchedProducts: matched.length,
    applications: apps.size,
    companies: new Set(matched.map((p) => normFirm(p.labeler_name))).size,
    groups: groups.size,
    setids,
    mode,
  };
}

/** Trim an openFDA NDC result to the fields we use. */
export function trimNdc(r: Record<string, unknown>): NdcProduct {
  const of = (r["openfda"] ?? {}) as Record<string, unknown>;
  const first = <T>(v: unknown): T | null => (Array.isArray(v) && v.length > 0 ? (v[0] as T) : null);
  const str = (v: unknown) => (typeof v === "string" ? v : null);
  return {
    product_ndc: String(r["product_ndc"] ?? ""),
    generic_name: str(r["generic_name"]),
    brand_name: str(r["brand_name"]),
    labeler_name: String(r["labeler_name"] ?? ""),
    active_ingredients: Array.isArray(r["active_ingredients"])
      ? (r["active_ingredients"] as { name?: string; strength?: string }[])
          .filter((a) => typeof a.name === "string")
          .map((a) => ({ name: a.name as string, strength: a.strength }))
      : [],
    application_number: str(r["application_number"]),
    marketing_category: str(r["marketing_category"]),
    marketing_start_date: str(r["marketing_start_date"]),
    dosage_form: str(r["dosage_form"]),
    route: Array.isArray(r["route"]) ? (r["route"] as string[]) : [],
    product_type: str(r["product_type"]),
    finished: typeof r["finished"] === "boolean" ? (r["finished"] as boolean) : null,
    spl_set_id: first<string>(of["spl_set_id"]),
    original_packager: first<boolean>(of["is_original_packager"]),
  };
}
