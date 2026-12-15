// Pure aggregation: harvested FDA records → one drug's dependency chain.
import { type BulkListing, listingsForDrug } from "./bulk";
import { coreTokens, fullTokens, normFirm, productContains, productMatches } from "./names";
import { type Registry, countryForFirmName } from "./registry";
import type { SplActive, SplProduct, SplRecord } from "./spl";
import type { ActiveComponent, Counted, DrugChain, SiteUse, Supplier } from "@acute/shared";

/** The FDA-record part of a drug's chain (build.ts adds modality and how-it's-made). */
export type DrugSupply = Omit<DrugChain, "modality" | "made">;

export interface HarvestInfo {
  target: string;
  form: string | null;
  acceptAll: boolean;
  matchedProducts: number;
  applications: number;
  companies: number;
  ndcUrls: string[];
  setids: string[];
  /** "combination": the drug is listed only inside combination products */
  mode?: "exact" | "combination";
}

/** Operations that say nothing about where the drug is made. */
const IGNORED_OPS = new Set(["REPACK", "RELABEL"]);

function productIsDrug(p: SplProduct, h: Pick<HarvestInfo, "target" | "form" | "acceptAll" | "mode">): boolean {
  if (h.form && !(p.form ?? "").toUpperCase().includes(h.form.toUpperCase())) return false;
  if (h.acceptAll) return p.actives.length > 0;
  const actives = p.actives.map((a) => ({ substance: a.name, moiety: a.moiety }));
  return h.mode === "combination" ? productContains(actives, h.target) : productMatches(actives, h.target);
}

/** Is this component the target drug itself (not a combination partner)? */
function isOwnComponent(moiety: string, forms: Counted[], target: string): boolean {
  const t = [...coreTokens(target)].sort().join(" ");
  return [moiety, ...forms.map((f) => f.name)].some((n) => [...coreTokens(n)].sort().join(" ") === t);
}

/** Moieties FDA files mineral salts under: "SODIUM CATION", "CHLORIDE ION". */
const ION = /\b(CATION|ANION|ION)\b/i;

/**
 * Which component an active ingredient belongs to. FDA files a salt such as
 * sodium chloride under each of its ions, or under no moiety at all; those
 * group by the salt itself. Everything else groups by its moiety, compared
 * without salt words, so "HEPARIN" and an unfiled "HEPARIN SODIUM" are one.
 */
function componentOf(a: SplActive): { key: string; moiety: string; moietyUnii: string | null; named: boolean } {
  const ionic = a.moiety ? ION.test(a.moiety) : coreTokens(a.name).size === 0;
  if (ionic) {
    return { key: `salt:${[...fullTokens(a.name)].sort().join(" ")}`, moiety: a.name, moietyUnii: null, named: false };
  }
  const name = a.moiety ?? a.name;
  const core = [...coreTokens(name)].sort().join(" ");
  return { key: `core:${core || name.toLowerCase()}`, moiety: name, moietyUnii: a.moietyUnii, named: a.moiety != null };
}

function bump(m: Map<string, Counted>, name: string, unii: string | null): void {
  const k = unii ?? `name:${name.toLowerCase()}`;
  const c = m.get(k) ?? { name, unii, products: 0 };
  c.products += 1;
  m.set(k, c);
}

function sortCounted(m: Map<string, Counted>): Counted[] {
  return [...m.values()].sort((a, b) => b.products - a.products || a.name.localeCompare(b.name));
}

export function suppliersFrom(listings: BulkListing[], reg: Registry): Supplier[] {
  const by = new Map<string, Supplier>();
  for (const l of listings) {
    const k = `${normFirm(l.supplier)}|${l.kind}`;
    const s = by.get(k) ?? { firm: l.supplier, country: countryForFirmName(reg, l.supplier), listed: [], kind: l.kind };
    if (l.listedName && !s.listed.some((x) => x.toLowerCase() === l.listedName.toLowerCase())) s.listed.push(l.listedName);
    by.set(k, s);
  }
  const rank = { active: 0, crude: 1, further_processing: 2 } as const;
  return [...by.values()].sort((a, b) => rank[a.kind] - rank[b.kind] || a.firm.localeCompare(b.firm));
}

export function assembleDrug(
  inn: string,
  h: HarvestInfo,
  records: SplRecord[],
  reg: Registry,
  bulk: BulkListing[],
): DrugSupply {
  const sites = new Map<string, SiteUse>();
  const forms = new Map<string, number>();
  const comps = new Map<string, { moiety: string; moietyUnii: string | null; named: boolean; forms: Map<string, Counted> }>();
  const inactive = new Map<string, Counted>();
  let labelsRead = 0;
  let labelsWithMakers = 0;
  let inactiveProducts = 0;

  for (const rec of records) {
    const prods = rec.products.filter((p) => productIsDrug(p, h));
    if (prods.length === 0) continue;
    labelsRead += 1;
    let hasMaker = false;
    for (const e of rec.establishments) {
      const ops = e.operations.filter((o) => !IGNORED_OPS.has(o));
      if (ops.length === 0) continue;
      const s = sites.get(e.duns) ?? { duns: e.duns, ops: [], labels: 0 };
      s.ops = [...new Set([...s.ops, ...ops])].sort();
      s.labels += 1;
      sites.set(e.duns, s);
      if (ops.includes("MANUFACTURE")) hasMaker = true;
    }
    if (hasMaker) labelsWithMakers += 1;
    for (const p of prods) {
      if (p.form) forms.set(p.form, (forms.get(p.form) ?? 0) + 1);
      const counted = new Set<string>();
      for (const a of p.actives) {
        const at = componentOf(a);
        const c = comps.get(at.key) ?? { ...at, forms: new Map<string, Counted>() };
        // a moiety FDA actually filed names the component better than a substance fallback
        if (!c.named && at.named) Object.assign(c, { moiety: at.moiety, moietyUnii: at.moietyUnii, named: true });
        const once = `${at.key}|${a.unii ?? a.name.toLowerCase()}`;
        if (!counted.has(once)) {
          counted.add(once);
          bump(c.forms, a.name, a.unii);
        }
        comps.set(at.key, c);
      }
      const seen = new Set<string>();
      for (const i of p.inactives) {
        const k = i.unii ?? i.name.toLowerCase();
        if (seen.has(k)) continue;
        seen.add(k);
        bump(inactive, i.name, i.unii);
      }
      if (p.inactives.length > 0) inactiveProducts += 1;
    }
  }

  // A drug sold only in combinations keeps its own component; the others are its partners.
  let compList = [...comps.values()];
  let combinedWith: string[] | undefined;
  if (h.mode === "combination") {
    const own = compList.filter((c) => isOwnComponent(c.moiety, [...c.forms.values()], h.target));
    combinedWith = [...new Set(compList.filter((c) => !own.includes(c)).map((c) => c.moiety))].sort();
    compList = own;
  }

  // No label matched: the chain still has one component, named as the treatment names it.
  const components: ActiveComponent[] =
    compList.length > 0
      ? compList.map((c) => ({
          moiety: c.moiety,
          moietyUnii: c.moietyUnii,
          forms: sortCounted(c.forms),
          suppliers: suppliersFrom(listingsForDrug(bulk, c.moiety), reg),
        }))
      : [{ moiety: h.target, moietyUnii: null, forms: [], suppliers: suppliersFrom(listingsForDrug(bulk, h.target), reg) }];
  components.sort((a, b) => a.moiety.localeCompare(b.moiety));

  const blendSuppliers =
    components.length > 1 && h.mode !== "combination" ? suppliersFrom(listingsForDrug(bulk, h.target), reg) : [];

  return {
    inn,
    fda: {
      products: h.matchedProducts,
      applications: h.applications,
      companies: h.companies,
      labelsRead,
      labelsWithMakers,
      queryUrls: h.ndcUrls,
    },
    forms: [...forms.entries()]
      .map(([form, products]) => ({ form, products }))
      .sort((a, b) => b.products - a.products || a.form.localeCompare(b.form)),
    sites: [...sites.values()].sort((a, b) => b.labels - a.labels || a.duns.localeCompare(b.duns)),
    components,
    blendSuppliers,
    inactive: sortCounted(inactive),
    inactiveProducts,
    ...(combinedWith && combinedWith.length > 0 ? { combinedWith } : {}),
  };
}
