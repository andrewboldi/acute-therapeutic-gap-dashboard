import { useMemo } from "react";
import { CountryBar, Swatch } from "../components/CountryBar";
import { PageHeader, Section } from "../components/ui";
import { TIER_TITLE, type TierKey, countryDrugs } from "../lib/chain";
import { plural } from "../lib/names";
import { regionOf } from "../lib/regions";
import { to, useTitle } from "../lib/router";
import { countryEntries, countryName, overview } from "../lib/supply";

const TIERS: TierKey[] = ["source", "active", "finished"];

export const TIER_PLACE_NOTE: Record<TierKey, string> = {
  source: "Firms registered to supply crude starting material",
  active: "Firms making or registered to supply active ingredients",
  finished: "Sites FDA labels name as making finished drugs",
};

/** One bar per step, across every drug: where the firms at that step are. */
export function WhereStepsHappen() {
  const o = overview();
  return (
    <div className="grid gap-8 md:grid-cols-3">
      {TIERS.map((k) => {
        const firms = o.places[k].reduce((n, p) => n + p.firms.length, 0);
        return (
          <div key={k} className="min-w-0">
            <h3 className="text-lg font-bold w-semi">{TIER_TITLE[k]}</h3>
            <p className="mb-3 text-sm text-fg3">
              {TIER_PLACE_NOTE[k]}: {firms.toLocaleString("en-US")}
            </p>
            <CountryBar places={o.places[k]} height={14} labels={5} />
          </div>
        );
      })}
    </div>
  );
}

export function Countries() {
  useTitle("Countries");
  const rows = useMemo(
    () =>
      [...countryEntries().values()]
        .map((e) => ({
          iso: e.iso,
          total: countryDrugs(e).size,
          source: e.tiers.source.size,
          active: e.tiers.active.size,
          finished: e.tiers.finished.size,
        }))
        .sort((a, b) => b.total - a.total || countryName(a.iso).localeCompare(countryName(b.iso))),
    [],
  );

  return (
    <>
      <PageHeader title="Countries">
        <p>
          Where each step of making these drugs happens, from FDA's records of {plural(rows.length, "country", "countries")}.
          Open a country to see the drugs and conditions that depend on it.
        </p>
      </PageHeader>

      <Section title="Where each step happens">
        <WhereStepsHappen />
      </Section>

      <Section title="Every country" aside="Number of drugs with a step there">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left">
            <thead className="text-sm text-fg3">
              <tr className="border-b border-rule">
                <th className="py-2 pr-4 font-medium">Country</th>
                <th className="py-2 pr-4 text-right font-medium">Any step</th>
                <th className="py-2 pr-4 text-right font-medium">Finished drug</th>
                <th className="py-2 pr-4 text-right font-medium">Active ingredient</th>
                <th className="py-2 text-right font-medium">Starting material</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.iso} className="border-b border-rule">
                  <td className="py-2 pr-4">
                    <span className="inline-flex items-center gap-2">
                      <Swatch iso={r.iso} />
                      <a className="plain font-semibold" href={to.country(r.iso)}>
                        {countryName(r.iso)}
                      </a>
                      {regionOf(r.iso) === "Europe" && <span className="hidden text-sm text-fg3 sm:inline">Europe</span>}
                    </span>
                  </td>
                  <td className="py-2 pr-4 text-right num font-semibold">{r.total}</td>
                  <td className="py-2 pr-4 text-right num text-fg2">{r.finished || ""}</td>
                  <td className="py-2 pr-4 text-right num text-fg2">{r.active || ""}</td>
                  <td className="py-2 text-right num text-fg2">{r.source || ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}
