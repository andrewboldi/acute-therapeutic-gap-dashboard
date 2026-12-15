import { useState } from "react";
import { Swatch } from "../components/CountryBar";
import { Clamped, FilterInput, Gap, PageHeader, Section, Stat } from "../components/ui";
import { TIER_TITLE, type Firm, type TierKey, countryDrugs } from "../lib/chain";
import { dashboard } from "../lib/data";
import { cap, firmName, plural } from "../lib/names";
import { regionOf } from "../lib/regions";
import { to, useTitle } from "../lib/router";
import { nodesById } from "../lib/selectors";
import { countryEntries, countryName, drugUses, supply } from "../lib/supply";
import { NotFound } from "./NotFound";

const TIER_HEADING: Record<TierKey, string> = {
  finished: "Finished drugs made here",
  active: "Active ingredients made or supplied from here",
  source: "Starting materials supplied from here",
};

const TIER_NOTE: Record<TierKey, string> = {
  finished: "Sites in this country that FDA labels name as manufacturing the drug.",
  active: "Firms here named on labels as making the active ingredient, or registered with FDA to supply it in bulk.",
  source: "Firms here registered with FDA to supply a crude form that is refined into the active ingredient.",
};

const PREVIEW = 12;

/** Drugs with a step here, busiest first; the first few until asked for all, or those matching the filter. */
function TierList({ map, filter }: { map: Map<string, Firm[]>; filter: string }) {
  const q = filter.trim().toLowerCase();
  const rows = [...map]
    .filter(([inn]) => !q || inn.toLowerCase().includes(q))
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  if (q && rows.length === 0) return <Gap>No drug matching "{filter.trim()}" at this step.</Gap>;
  return (
    <Clamped items={rows} limit={q ? Infinity : PREVIEW} className="grid gap-x-8 sm:grid-cols-2">
      {([inn, firms]) => (
        <li key={inn} className="border-b border-rule py-2">
          <a className="plain font-semibold" href={to.drug(inn)}>
            {cap(inn)}
          </a>
          <div className="text-sm text-fg2 w-narrow">
            {firms.slice(0, 4).map((f) => firmName(f.name)).join("; ")}
            {firms.length > 4 ? `; and ${firms.length - 4} more` : ""}
          </div>
        </li>
      )}
    </Clamped>
  );
}

function ConditionList({ rows, filter }: { rows: { id: string; name: string; inns: string[] }[]; filter: string }) {
  const q = filter.trim().toLowerCase();
  const matching = rows
    .filter((c) => !q || c.name.toLowerCase().includes(q) || c.inns.some((inn) => inn.toLowerCase().includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name));
  if (q && matching.length === 0) return <Gap>No condition here matches "{filter.trim()}".</Gap>;
  return (
    <Clamped items={matching} limit={q ? Infinity : PREVIEW * 2} className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
      {(c) => <ConditionRow key={c.id} id={c.id} name={c.name} inns={c.inns} />}
    </Clamped>
  );
}

export function ConditionRow({ id, name, inns }: { id: string; name: string; inns: string[] }) {
  return (
    <li className="border-b border-rule py-1.5">
      <a className="plain" href={to.condition(id)}>
        {name}
      </a>
      <span className="ml-2 text-sm text-fg3 w-narrow">
        via {inns.slice(0, 3).join(", ")}
        {inns.length > 3 ? ` and ${inns.length - 3} more` : ""}
      </span>
    </li>
  );
}

export function CountryPage({ iso }: { iso: string }) {
  const e = countryEntries().get(iso);
  useTitle(e ? countryName(iso) : null);
  const [filter, setFilter] = useState("");
  if (!e) return <NotFound what="country" />;
  const drugs = countryDrugs(e);
  const total = Object.keys(supply.drugs).length;
  const region = regionOf(iso);
  const byId = nodesById(dashboard);

  // conditions whose standard of care or generic option uses a drug with a step here
  const conditions = new Map<string, string[]>();
  for (const inn of drugs) {
    for (const u of drugUses(inn)) {
      if (!u.roles.includes("frontier") && !u.roles.includes("generic")) continue;
      conditions.set(u.diseaseId, [...(conditions.get(u.diseaseId) ?? []), inn]);
    }
  }

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Countries", href: "#/countries" }]}
        title={
          <span className="inline-flex items-center gap-4">
            <Swatch iso={iso} size={22} />
            {countryName(iso)}
          </span>
        }
      >
        <p>
          {drugs.size.toLocaleString("en-US")} of the {total.toLocaleString("en-US")} drugs on this site{" "}
          {drugs.size === 1 ? "has" : "have"} at least one step of their supply chain in {countryName(iso)}
          {region === "Europe" ? ", grouped with Europe in this site's colors" : ""}.
        </p>
      </PageHeader>

      <div className="mb-4 flex flex-wrap gap-x-10 gap-y-4">
        <Stat value={e.tiers.finished.size} label="finished drugs made here" />
        <Stat value={e.tiers.active.size} label="active ingredients from here" />
        <Stat value={e.tiers.source.size} label="starting materials from here" />
        <Stat value={conditions.size} label="conditions that rely on them" />
      </div>

      {drugs.size > PREVIEW && (
        <div className="mt-8">
          <FilterInput value={filter} onChange={setFilter} placeholder="Find a drug or condition in these lists" label="Find a drug or condition" />
        </div>
      )}

      {(["finished", "active", "source"] as TierKey[]).map((k) => (
        <Section key={k} title={TIER_HEADING[k]} aside={`${TIER_TITLE[k]}: ${plural(e.tiers[k].size, "drug")}`}>
          <p className="mb-4 max-w-prose text-sm text-fg3">{TIER_NOTE[k]}</p>
          {e.tiers[k].size > 0 ? <TierList map={e.tiers[k]} filter={filter} /> : <Gap>None in the records we read.</Gap>}
        </Section>
      ))}

      {conditions.size > 0 && (
        <Section title="Conditions that rely on it" aside="Through their standard of care or generic option">
          <ConditionList
            rows={[...conditions].map(([id, inns]) => ({ id, name: byId.get(id)?.name ?? id, inns }))}
            filter={filter}
          />
        </Section>
      )}
    </>
  );
}
