import type { DrugChain, SupplyChainFile } from "@acute/shared";
import raw from "@data/supply-chain.json";
import {
  type CountryEntry,
  type DrugUse,
  type IngredientEntry,
  type Place,
  type Tier,
  type TierKey,
  allPlaces,
  concentration,
  countryIndex,
  ingredientIndex,
  tiers,
  usesByInn,
} from "./chain";
import { dashboard } from "./data";

export const supply = raw as unknown as SupplyChainFile;

export function chainOf(inn: string): DrugChain | undefined {
  return supply.drugs[inn];
}

const tierCache = new Map<string, Record<TierKey, Tier>>();
export function tiersOf(inn: string): Record<TierKey, Tier> | null {
  const c = supply.drugs[inn];
  if (!c) return null;
  let t = tierCache.get(inn);
  if (!t) tierCache.set(inn, (t = tiers(supply, c)));
  return t;
}

// FDA's spellings, with a few made plainer for reading.
const NAME_OVERRIDES: Record<string, string> = {
  KOR: "South Korea",
  PRK: "North Korea",
  MMR: "Myanmar",
  COG: "Republic of the Congo",
  COD: "DR Congo",
  MAC: "Macao",
  CZE: "Czechia",
};

export function countryName(iso: string | null | undefined): string {
  if (!iso) return "Country not given";
  return NAME_OVERRIDES[iso] ?? supply.countries[iso] ?? iso;
}

let uses: Map<string, DrugUse[]> | null = null;
export function drugUses(inn: string): DrugUse[] {
  uses ??= usesByInn(dashboard);
  return uses.get(inn) ?? [];
}

let countries: Map<string, CountryEntry> | null = null;
export function countryEntries(): Map<string, CountryEntry> {
  countries ??= countryIndex(supply);
  return countries;
}

let ingredients: Map<string, IngredientEntry> | null = null;
export function ingredientEntries(): Map<string, IngredientEntry> {
  ingredients ??= ingredientIndex(supply);
  return ingredients;
}

/** Structure drawing for a UNII, if the build rendered one. */
export function structureUrl(unii: string | null | undefined): string | null {
  if (!unii || !supply.substances[unii]?.structure) return null;
  return `${import.meta.env.BASE_URL}structures/unii/${unii}.svg`;
}

let overviewCache: {
  places: Record<TierKey, Place[]>;
  concentration: ReturnType<typeof concentration>;
} | null = null;
export function overview() {
  overviewCache ??= {
    places: {
      source: allPlaces(supply, "source"),
      active: allPlaces(supply, "active"),
      finished: allPlaces(supply, "finished"),
    },
    concentration: concentration(supply),
  };
  return overviewCache;
}
