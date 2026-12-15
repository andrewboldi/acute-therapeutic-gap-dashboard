import type { Firm, Place } from "./chain";
import { type Region, regionOf, regionRank } from "./regions";

export interface Segment {
  /** an ISO3 code, "rest:<Region>" for merged small countries, or "unknown" */
  key: string;
  /** set when the segment is one country */
  iso: string | null;
  /** null for firms with no country */
  region: Region | null;
  /** countries merged into the segment (1 for a single country, 0 for unknown) */
  countries: number;
  /** ISO3 codes merged into a "rest" segment */
  members: string[];
  firms: Firm[];
}

/**
 * Bar segments in fixed region order (US, India, China, Europe, elsewhere),
 * largest country first within a region. Only the `maxCountries` largest
 * countries get their own segment; smaller ones merge into one segment per
 * region, so a bar with forty countries still reads as a handful of blocks.
 * Firms with no known country come last.
 */
export function barSegments(places: Place[], maxCountries = Infinity): Segment[] {
  const known = places.filter((p) => p.iso).sort((a, b) => b.firms.length - a.firms.length || a.iso!.localeCompare(b.iso!));
  const own = known.slice(0, maxCountries);
  const rest = known.slice(maxCountries);
  const segs: Segment[] = own.map((p) => ({
    key: p.iso!,
    iso: p.iso,
    region: regionOf(p.iso),
    countries: 1,
    members: [p.iso!],
    firms: p.firms,
  }));
  const byRegion = new Map<Region, Place[]>();
  for (const p of rest) {
    const r = regionOf(p.iso);
    byRegion.set(r, [...(byRegion.get(r) ?? []), p]);
  }
  for (const [region, ps] of byRegion) {
    segs.push({
      key: `rest:${region}`,
      iso: null,
      region,
      countries: ps.length,
      members: ps.map((p) => p.iso!),
      firms: ps.flatMap((p) => p.firms),
    });
  }
  segs.sort(
    (a, b) =>
      regionRank(a.region!) - regionRank(b.region!) ||
      Number(a.key.startsWith("rest:")) - Number(b.key.startsWith("rest:")) ||
      b.firms.length - a.firms.length,
  );
  const unknown = places.find((p) => !p.iso);
  if (unknown) segs.push({ key: "unknown", iso: null, region: null, countries: 0, members: [], firms: unknown.firms });
  return segs;
}
