import { useState } from "react";
import { type Segment, barSegments } from "../lib/bars";
import type { Place } from "../lib/chain";
import { REGIONS, REGION_COLOR, REGION_LABEL, regionOf, regionRank } from "../lib/regions";
import { to } from "../lib/router";
import { countryName } from "../lib/supply";

/** Segments in fixed region order (US, India, China, Europe, elsewhere), then by size; unknown last. */
export function orderPlaces(places: Place[]): Place[] {
  return [...places].sort((a, b) => {
    if (!a.iso !== !b.iso) return a.iso ? -1 : 1;
    return regionRank(regionOf(a.iso)) - regionRank(regionOf(b.iso)) || b.firms.length - a.firms.length;
  });
}

export function Swatch({ iso, size = 10 }: { iso: string | null; size?: number }) {
  return (
    <span
      aria-hidden
      className={`seg inline-block shrink-0 rounded-[2px] ${iso ? "" : "hatch"}`}
      style={{ width: size, height: size, background: iso ? REGION_COLOR[regionOf(iso)] : undefined }}
    />
  );
}

function segLabel(seg: Segment): string {
  if (seg.key === "unknown") return "Country unknown";
  if (seg.iso) return countryName(seg.iso);
  const n = seg.countries;
  return seg.region === "Other" ? `${n} more countries elsewhere` : `${n} more in ${REGION_LABEL[seg.region!]}`;
}

function segColor(seg: Segment): string | undefined {
  return seg.region ? REGION_COLOR[seg.region] : undefined;
}

function BarSegments({
  segs,
  height,
  hover,
  setHover,
}: {
  segs: Segment[];
  height: number;
  hover?: number | null;
  setHover?: (i: number | null) => void;
}) {
  return (
    <>
      {segs.map((seg, i) => (
        <div
          key={seg.key}
          className={`seg first:rounded-l last:rounded-r ${seg.region ? "" : "hatch"}`}
          style={{
            height,
            flexGrow: seg.firms.length,
            flexBasis: 0,
            minWidth: 3,
            background: segColor(seg),
            opacity: hover == null || hover === i ? 1 : 0.45,
          }}
          onMouseEnter={setHover ? () => setHover(i) : undefined}
          onMouseLeave={setHover ? () => setHover(null) : undefined}
        />
      ))}
    </>
  );
}

const ariaFor = (segs: Segment[]) =>
  [...segs]
    .sort((a, b) => b.firms.length - a.firms.length)
    .map((s) => `${segLabel(s)} ${s.firms.length}`)
    .join(", ");

/**
 * One bar per tier: each segment is a country, colored by region, sized by the
 * number of firms there; small countries merge per region. Country names are
 * always written out below it.
 */
export function CountryBar({
  places,
  height = 10,
  labels = 3,
  maxCountries = 10,
  linkCountries = true,
}: {
  places: Place[];
  height?: number;
  /** how many country labels to write out */
  labels?: number;
  /** countries that get their own segment; the rest merge per region */
  maxCountries?: number;
  linkCountries?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const segs = barSegments(places, maxCountries);
  if (segs.length === 0) return null;
  const countries = places.filter((p) => p.iso).sort((a, b) => b.firms.length - a.firms.length);
  const shown = countries.slice(0, labels);
  const rest = countries.slice(labels);
  const unknown = places.find((p) => !p.iso);
  const h = hover != null ? segs[hover] : null;

  return (
    <div className="min-w-0">
      <div className="relative">
        <div className="flex w-full gap-[2px]" style={{ height }} role="img" aria-label={ariaFor(segs)}>
          <BarSegments segs={segs} height={height} hover={hover} setHover={setHover} />
        </div>
        {h && (
          <div
            className="pointer-events-none absolute left-0 top-full z-20 mt-1.5 max-w-xs rounded border border-rule bg-surface px-2.5 py-1.5 text-xs shadow-sm"
            role="tooltip"
          >
            <div className="font-semibold">
              {segLabel(h)}: {h.firms.length} {h.firms.length === 1 ? "firm" : "firms"}
            </div>
            {h.members.length > 1 && <div className="text-fg2">{h.members.map((m) => countryName(m)).join(", ")}</div>}
            <div className="text-fg2 w-narrow">
              {h.firms.slice(0, 6).map((f) => f.name).join("; ")}
              {h.firms.length > 6 ? `; and ${h.firms.length - 6} more` : ""}
            </div>
          </div>
        )}
      </div>
      <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] leading-tight text-fg2 w-narrow">
        {shown.map((p) => (
          <li key={p.iso} className="inline-flex items-center gap-1.5">
            <Swatch iso={p.iso} size={9} />
            {linkCountries ? (
              <a className="plain" href={to.country(p.iso!)}>
                {countryName(p.iso)}
              </a>
            ) : (
              <span>{countryName(p.iso)}</span>
            )}
            <span className="text-fg3">{p.firms.length}</span>
          </li>
        ))}
        {rest.length > 0 && (
          <li className="text-fg3" title={rest.map((p) => `${countryName(p.iso)} ${p.firms.length}`).join(", ")}>
            and {rest.length} more {rest.length === 1 ? "country" : "countries"}
          </li>
        )}
        {unknown && (
          <li className="inline-flex items-center gap-1.5 text-fg3">
            <Swatch iso={null} size={9} />
            unknown {unknown.firms.length}
          </li>
        )}
      </ul>
    </div>
  );
}

/** A small bar for tables, with a shared legend on the page; hover names each country. */
export function MiniBar({ places, height = 8 }: { places: Place[]; height?: number }) {
  const segs = barSegments(places, 6);
  if (segs.length === 0) return <span className="text-sm text-fg3">None on record</span>;
  const label = ariaFor(segs);
  return (
    <div className="flex w-full gap-[2px]" style={{ height }} role="img" aria-label={label} title={label}>
      <BarSegments segs={segs} height={height} />
    </div>
  );
}

export function RegionLegend() {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-fg2" aria-label="Colors by region">
      {REGIONS.map((r) => (
        <li key={r} className="inline-flex items-center gap-1.5">
          <span aria-hidden className="seg inline-block h-2.5 w-2.5 rounded-[2px]" style={{ background: REGION_COLOR[r] }} />
          {REGION_LABEL[r]}
        </li>
      ))}
      <li className="inline-flex items-center gap-1.5">
        <span aria-hidden className="seg hatch inline-block h-2.5 w-2.5 rounded-[2px]" />
        Country unknown
      </li>
    </ul>
  );
}
