// FDA Drug Establishments Current Registration Site (DECRS) → who/where index.
//
// Source file: https://www.accessdata.fda.gov/cder/drls_reg.zip (drls_reg.txt,
// tab-separated, Latin-1). Every establishment that makes, tests or packs a drug
// for the US market registers here with its D-U-N-S number; the address ends in
// "Country Name (ISO3)". We keep ONLY firm name, country and business
// operations: the file also carries named contact people and e-mail addresses,
// which are personal data and are never read into the output.
import { normFirm } from "./names";

export const REGISTRY_URL = "https://www.accessdata.fda.gov/cder/drls_reg.zip";

export interface RegisteredSite {
  duns: string; // no leading zeros
  fei: string | null;
  name: string;
  /** ISO 3166-1 alpha-3, from the "(XXX)" suffix of the address; null if absent */
  country: string | null;
  /** operations the site registered for, e.g. ["API MANUFACTURE", "ANALYSIS"] */
  operations: string[];
  registrant: string | null;
}

export interface Registry {
  byDuns: Map<string, RegisteredSite>;
  /** normalized firm or registrant name → countries seen under that name */
  countriesByName: Map<string, Set<string>>;
  /** ISO3 → country name as FDA spells it */
  countryNames: Map<string, string>;
}

export function stripZeros(id: string): string {
  const t = id.trim().replace(/^0+/, "");
  return t === "" ? "0" : t;
}

/** "…, Gifu 509-4263, Japan (JPN)" → { iso3: "JPN", name: "Japan" } */
export function parseCountry(address: string): { iso3: string; name: string } | null {
  // FDA writes one country name with a comma in it: "Korea, South".
  const m = /,\s*(Korea, (?:South|North)|[^,()]+?)\s*\(([A-Z]{3})\)\s*$/.exec(address.trim());
  if (!m || !m[1] || !m[2]) return null;
  return { iso3: m[2], name: m[1].trim() };
}

export function parseRegistry(text: string): Registry {
  const lines = text.split(/\r?\n/);
  const header = (lines[0] ?? "").split("\t").map((h) => h.trim());
  const col = (n: string) => header.indexOf(n);
  const iFei = col("FEI_NUMBER");
  const iDuns = col("DUNS_NUMBER");
  const iName = col("FIRM_NAME");
  const iAddr = col("ADDRESS");
  const iOps = col("OPERATIONS");
  const iReg = col("REGISTRANT_NAME");
  if ([iDuns, iName, iAddr, iOps].some((i) => i < 0)) {
    throw new Error(`registry: unexpected header ${header.join("|")}`);
  }
  const byDuns = new Map<string, RegisteredSite>();
  const countriesByName = new Map<string, Set<string>>();
  const countryNames = new Map<string, string>();
  const addName = (n: string | null, c: string | null) => {
    if (!n || !c) return;
    const k = normFirm(n);
    if (!k) return;
    const s = countriesByName.get(k) ?? new Set<string>();
    s.add(c);
    countriesByName.set(k, s);
  };
  for (const line of lines.slice(1)) {
    if (!line.trim()) continue;
    const p = line.split("\t").map((c) => c.trim());
    const duns = p[iDuns];
    if (!duns) continue;
    const country = parseCountry(p[iAddr] ?? "");
    if (country) countryNames.set(country.iso3, country.name);
    const site: RegisteredSite = {
      duns: stripZeros(duns),
      fei: iFei >= 0 && p[iFei] ? p[iFei]! : null,
      name: p[iName] ?? "",
      country: country?.iso3 ?? null,
      operations: (p[iOps] ?? "")
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean),
      registrant: iReg >= 0 ? p[iReg] || null : null,
    };
    byDuns.set(site.duns, site);
    addName(site.name, site.country);
    addName(site.registrant, site.country);
  }
  return { byDuns, countriesByName, countryNames };
}

/**
 * Country of a company named only by name (bulk-ingredient listings carry no
 * D-U-N-S). Exact match after normalization; a name registered in more than
 * one country is ambiguous and returns null rather than a guess.
 */
export function countryForFirmName(reg: Registry, name: string): string | null {
  const s = reg.countriesByName.get(normFirm(name));
  if (!s || s.size !== 1) return null;
  return [...s][0] ?? null;
}
