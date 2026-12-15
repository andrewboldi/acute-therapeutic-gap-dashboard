// Pure functions that turn data/supply-chain.json into the three tiers the site
// draws (made from → active ingredient → finished drug) and the reverse
// indexes (country → drugs, ingredient → drugs, drug → conditions). Nothing
// here adds facts: every name and country comes from a field in the file.
import type { Dashboard, DrugChain, Regimen, Supplier, SupplyChainFile } from "@acute/shared";

export type TierKey = "source" | "active" | "finished";

export interface Firm {
  name: string;
  /** "label": an FDA label names the site; "registered": the firm is registered to supply it in bulk */
  basis: "label" | "registered";
}

export interface Place {
  /** ISO3, or null when the source gives no country */
  iso: string | null;
  firms: Firm[];
}

export interface TierName {
  text: string;
  /** ingredient page key (a UNII), when there is one */
  key?: string;
}

export interface Tier {
  key: TierKey;
  names: TierName[];
  places: Place[];
  firmCount: number;
}

export const TIER_TITLE: Record<TierKey, string> = {
  source: "Made from",
  active: "Active ingredient",
  finished: "Finished drug",
};

/** Lowercase, punctuation-free firm name without legal-form words, for de-duplication only. */
export function firmKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w && !LEGAL.has(w))
    .join(" ");
}
const LEGAL = new Set([
  "inc", "incorporated", "llc", "ltd", "limited", "co", "corp", "corporation", "company", "gmbh", "ag", "sa",
  "spa", "srl", "sl", "sau", "bv", "nv", "plc", "pvt", "private", "pte", "pty", "kg", "ab", "as", "oy", "the",
]);

/** Group firms by country; one firm counts once per country even if two sources name it. */
export function groupPlaces(entries: { iso: string | null; firm: Firm }[]): Place[] {
  const byIso = new Map<string | null, Map<string, Firm>>();
  for (const { iso, firm } of entries) {
    let firms = byIso.get(iso);
    if (!firms) byIso.set(iso, (firms = new Map()));
    const k = firmKey(firm.name);
    const prev = firms.get(k);
    // a label naming the site is stronger evidence than a registration
    if (!prev || (prev.basis === "registered" && firm.basis === "label")) firms.set(k, firm);
  }
  return [...byIso]
    .map(([iso, firms]) => ({ iso, firms: [...firms.values()].sort((a, b) => a.name.localeCompare(b.name)) }))
    .sort((a, b) => b.firms.length - a.firms.length || (a.iso ?? "~").localeCompare(b.iso ?? "~"));
}

const countFirms = (places: Place[]) => places.reduce((n, p) => n + p.firms.length, 0);

function supplierEntries(suppliers: Supplier[], kind: Supplier["kind"]) {
  return suppliers
    .filter((s) => s.kind === kind)
    .map((s) => ({ iso: s.country, firm: { name: s.firm, basis: "registered" as const } }));
}

function siteEntries(file: SupplyChainFile, chain: DrugChain, op: string) {
  return chain.sites
    .filter((s) => s.ops.includes(op))
    .map((s) => {
      const site = file.sites[s.duns];
      return { iso: site?.country ?? null, firm: { name: site?.name ?? `D-U-N-S ${s.duns}`, basis: "label" as const } };
    });
}

function uniqueNames(names: TierName[]): TierName[] {
  const seen = new Set<string>();
  return names.filter((n) => {
    const k = n.text.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** What the drug is made from, as named by the sources, most specific first. */
export function sourceNames(file: SupplyChainFile, chain: DrugChain): TierName[] {
  const out: TierName[] = [];
  for (const c of chain.components) {
    for (const u of [...c.forms.map((f) => f.unii), c.moietyUnii]) {
      const sub = u ? file.substances[u] : undefined;
      if (!sub) continue;
      if (sub.parent) out.push({ text: sub.parent.name, key: sub.parent.unii ?? undefined });
      else if (sub.organism) out.push({ text: [sub.organism, ...sub.parts].join(" ") });
    }
  }
  for (const m of chain.made.startingMaterials) {
    if (m.role === "starting material" || m.role === "biological source") out.push({ text: m.name });
  }
  for (const c of chain.components) {
    for (const s of c.suppliers) if (s.kind === "crude") for (const l of s.listed) out.push({ text: l });
  }
  return uniqueNames(out);
}

export function tiers(file: SupplyChainFile, chain: DrugChain): Record<TierKey, Tier> {
  const allSuppliers = [...chain.components.flatMap((c) => c.suppliers), ...chain.blendSuppliers];

  const sourcePlaces = groupPlaces(supplierEntries(allSuppliers, "crude"));
  const activePlaces = groupPlaces([
    ...siteEntries(file, chain, "API MANUFACTURE"),
    ...supplierEntries(allSuppliers, "active"),
  ]);
  const finishedPlaces = groupPlaces(siteEntries(file, chain, "MANUFACTURE"));

  const activeNames = uniqueNames(
    chain.components.flatMap((c) =>
      c.forms.length > 0
        ? c.forms.map((f) => ({ text: f.name, key: f.unii ?? undefined }))
        : [{ text: c.moiety, key: c.moietyUnii ?? undefined }],
    ),
  );

  return {
    source: { key: "source", names: sourceNames(file, chain), places: sourcePlaces, firmCount: countFirms(sourcePlaces) },
    active: { key: "active", names: activeNames, places: activePlaces, firmCount: countFirms(activePlaces) },
    finished: {
      key: "finished",
      names: chain.forms.slice(0, 3).map((f) => ({ text: f.form })),
      places: finishedPlaces,
      firmCount: countFirms(finishedPlaces),
    },
  };
}

// ---------- drug → conditions ----------

export type Role = "frontier" | "generic" | "emerging";

export interface DrugUse {
  diseaseId: string;
  /** indexes into the condition's TCR list (its strata, in dashboard order) */
  strata: number[];
  roles: Role[];
}

export function regimensOf(t: Dashboard["tcrs"][number]): { role: Role; regimen: Regimen }[] {
  const out: { role: Role; regimen: Regimen }[] = [{ role: "frontier", regimen: t.frontier_soc }];
  if (t.generic_best) out.push({ role: "generic", regimen: t.generic_best });
  for (const r of t.emerging) out.push({ role: "emerging", regimen: r });
  return out;
}

/** TCRs grouped by condition, in dashboard order. */
export function tcrsByDisease(d: Dashboard): Map<string, Dashboard["tcrs"]> {
  const m = new Map<string, Dashboard["tcrs"]>();
  for (const t of d.tcrs) {
    const a = m.get(t.disease_id);
    if (a) a.push(t);
    else m.set(t.disease_id, [t]);
  }
  return m;
}

export function usesByInn(d: Dashboard): Map<string, DrugUse[]> {
  const out = new Map<string, Map<string, DrugUse>>();
  for (const [diseaseId, tcrs] of tcrsByDisease(d)) {
    tcrs.forEach((t, i) => {
      for (const { role, regimen } of regimensOf(t)) {
        for (const drug of regimen.drugs) {
          let byDisease = out.get(drug.inn);
          if (!byDisease) out.set(drug.inn, (byDisease = new Map()));
          let use = byDisease.get(diseaseId);
          if (!use) byDisease.set(diseaseId, (use = { diseaseId, strata: [], roles: [] }));
          if (!use.strata.includes(i)) use.strata.push(i);
          if (!use.roles.includes(role)) use.roles.push(role);
        }
      }
    });
  }
  return new Map([...out].map(([inn, m]) => [inn, [...m.values()]]));
}

// ---------- country → drugs ----------

export interface CountryEntry {
  iso: string;
  /** inn → firms in this country, per tier */
  tiers: Record<TierKey, Map<string, Firm[]>>;
}

export function countryIndex(file: SupplyChainFile): Map<string, CountryEntry> {
  const out = new Map<string, CountryEntry>();
  for (const chain of Object.values(file.drugs)) {
    const t = tiers(file, chain);
    for (const key of ["source", "active", "finished"] as TierKey[]) {
      for (const place of t[key].places) {
        if (!place.iso) continue;
        let e = out.get(place.iso);
        if (!e) {
          e = { iso: place.iso, tiers: { source: new Map(), active: new Map(), finished: new Map() } };
          out.set(place.iso, e);
        }
        e.tiers[key].set(chain.inn, place.firms);
      }
    }
  }
  return out;
}

/** Distinct drugs with any tier in the country. */
export function countryDrugs(e: CountryEntry): Set<string> {
  return new Set([...e.tiers.source.keys(), ...e.tiers.active.keys(), ...e.tiers.finished.keys()]);
}

// ---------- ingredient → drugs ----------

export interface IngredientUse {
  inn: string;
  /** products of the drug that contain it */
  products: number;
  /** products of the drug with an ingredient list */
  of: number;
}

export interface IngredientEntry {
  key: string;
  unii: string | null;
  name: string;
  active: IngredientUse[];
  inactive: IngredientUse[];
}

/** Page key for an ingredient: its UNII, or its name when FDA gave none. */
export function ingredientKey(unii: string | null | undefined, name: string): string {
  return unii ?? `name-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
}

export function ingredientIndex(file: SupplyChainFile): Map<string, IngredientEntry> {
  const out = new Map<string, IngredientEntry>();
  const entry = (unii: string | null, name: string) => {
    const key = ingredientKey(unii, name);
    let e = out.get(key);
    if (!e) out.set(key, (e = { key, unii, name, active: [], inactive: [] }));
    return e;
  };
  // one use per drug: an ingredient listed under two components counts once, at its largest
  const add = (list: IngredientUse[], use: IngredientUse) => {
    const prev = list.find((u) => u.inn === use.inn);
    if (!prev) list.push(use);
    else prev.products = Math.max(prev.products, use.products);
  };
  for (const chain of Object.values(file.drugs)) {
    for (const c of chain.components) {
      for (const f of c.forms) add(entry(f.unii, f.name).active, { inn: chain.inn, products: f.products, of: chain.fda.products });
    }
    for (const i of chain.inactive) {
      add(entry(i.unii, i.name).inactive, { inn: chain.inn, products: i.products, of: chain.inactiveProducts });
    }
  }
  for (const e of out.values()) {
    e.active.sort((a, b) => b.products - a.products || a.inn.localeCompare(b.inn));
    e.inactive.sort((a, b) => b.products / Math.max(1, b.of) - a.products / Math.max(1, a.of) || a.inn.localeCompare(b.inn));
  }
  return out;
}

/** Suppliers of an ingredient across every drug it is active in, de-duplicated by firm and kind. */
export function suppliersOfIngredient(file: SupplyChainFile, key: string): Supplier[] {
  const seen = new Map<string, Supplier>();
  for (const chain of Object.values(file.drugs)) {
    for (const c of chain.components) {
      if (!c.forms.some((f) => ingredientKey(f.unii, f.name) === key)) continue;
      for (const s of c.suppliers) {
        const k = `${firmKey(s.firm)}|${s.kind}`;
        if (!seen.has(k)) seen.set(k, s);
      }
    }
  }
  return [...seen.values()];
}

// ---------- overview ----------

/** Every firm at a tier across all drugs, grouped by country (a firm counts once). */
export function allPlaces(file: SupplyChainFile, key: TierKey): Place[] {
  const entries: { iso: string | null; firm: Firm }[] = [];
  for (const chain of Object.values(file.drugs)) {
    for (const p of tiers(file, chain)[key].places) for (const firm of p.firms) entries.push({ iso: p.iso, firm });
  }
  return groupPlaces(entries);
}

export interface Concentration {
  inn: string;
  firms: number;
  /** the single country, when every firm with a known country is there */
  iso: string | null;
}

/**
 * Drugs whose active ingredient depends on one firm, or on firms in one country.
 * Firms without a known country make the country claim unprovable, so those
 * drugs are left out of the one-country list.
 */
export function concentration(file: SupplyChainFile): { oneFirm: Concentration[]; oneCountry: Concentration[] } {
  const oneFirm: Concentration[] = [];
  const oneCountry: Concentration[] = [];
  for (const chain of Object.values(file.drugs)) {
    const t = tiers(file, chain).active;
    if (t.firmCount === 0) continue;
    if (t.firmCount === 1) {
      oneFirm.push({ inn: chain.inn, firms: 1, iso: t.places[0]!.iso });
    } else if (t.places.length === 1 && t.places[0]!.iso) {
      oneCountry.push({ inn: chain.inn, firms: t.firmCount, iso: t.places[0]!.iso });
    }
  }
  const by = (a: Concentration, b: Concentration) => b.firms - a.firms || a.inn.localeCompare(b.inn);
  return { oneFirm: oneFirm.sort(by), oneCountry: oneCountry.sort(by) };
}
