import { useMemo, useState } from "react";
import type { DiseaseNode } from "@acute/shared";
import { MiniBar, RegionLegend } from "../components/CountryBar";
import { FilterInput, PageHeader } from "../components/ui";
import { type Firm, type Place, groupPlaces, tcrsByDisease } from "../lib/chain";
import { dashboard } from "../lib/data";
import { cap, plural } from "../lib/names";
import { to, useTitle } from "../lib/router";
import { tiersOf } from "../lib/supply";

interface Row {
  node: DiseaseNode;
  soc: string[];
  places: Place[];
  shortage: boolean;
}

function rows(): Row[] {
  const byDisease = tcrsByDisease(dashboard);
  const out: Row[] = [];
  for (const node of dashboard.ontology) {
    const tcrs = byDisease.get(node.id);
    if (!tcrs) continue;
    const soc = [...new Set(tcrs.flatMap((t) => t.frontier_soc.drugs.map((d) => d.inn)))];
    const entries: { iso: string | null; firm: Firm }[] = [];
    for (const inn of soc) {
      for (const p of tiersOf(inn)?.active.places ?? []) for (const firm of p.firms) entries.push({ iso: p.iso, firm });
    }
    const shortage = tcrs.some((t) => t.frontier_soc.drugs.some((d) => d.generic_status.in_shortage));
    out.push({ node, soc, places: groupPlaces(entries), shortage });
  }
  return out;
}

export function Conditions() {
  useTitle("Conditions");
  const [q, setQ] = useState("");
  const [lifestyle, setLifestyle] = useState(false);
  const all = useMemo(rows, []);
  const lifestyleN = all.filter((r) => r.node.lifestyle_modifiable).length;
  const shown = all.filter(
    (r) =>
      (lifestyle || !r.node.lifestyle_modifiable) &&
      (!q.trim() ||
        `${r.node.name} ${r.node.system} ${r.soc.join(" ")}`.toLowerCase().includes(q.trim().toLowerCase())),
  );
  const systems = [...new Set(shown.map((r) => r.node.system))].sort();

  return (
    <>
      <PageHeader title="Conditions">
        <p>
          {plural(all.length, "condition")} where the best treatment is a drug. Open one to see its treatments and where
          each comes from.
        </p>
      </PageHeader>

      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="w-full max-w-md">
          <FilterInput value={q} onChange={setQ} placeholder="Filter by condition, organ system or drug" label="Filter conditions" />
        </div>
        {lifestyleN > 0 && (
          <label className="flex items-center gap-2 text-sm text-fg2">
            <input type="checkbox" checked={lifestyle} onChange={(e) => setLifestyle(e.target.checked)} />
            Include {plural(lifestyleN, "condition")} mainly managed by diet and lifestyle
          </label>
        )}
      </div>

      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <p className="text-sm text-fg3">Bars show where the standard-of-care drugs' active ingredients are made or supplied from.</p>
        <RegionLegend />
      </div>

      {systems.length === 0 && <p className="text-fg3">No condition matches "{q.trim()}".</p>}

      {systems.map((system) => (
        <section key={system} className="border-t border-rule pt-5 pb-7">
          <h2 className="mb-3 text-lg font-bold w-semi">{system}</h2>
          <ul>
            {shown
              .filter((r) => r.node.system === system)
              .sort((a, b) => a.node.name.localeCompare(b.node.name))
              .map((r) => (
                <li
                  key={r.node.id}
                  className="grid grid-cols-1 gap-x-6 gap-y-1 border-t border-rule py-2.5 first:border-t-0 md:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(8rem,1fr)] md:items-center"
                >
                  <a className="plain font-semibold" href={to.condition(r.node.id)}>
                    {r.node.name}
                  </a>
                  <span className="text-[15px] text-fg2 w-narrow">
                    {r.soc.slice(0, 3).map(cap).join(", ")}
                    {r.soc.length > 3 ? `, and ${r.soc.length - 3} more` : ""}
                    {r.shortage && <span className="ml-2 text-sm font-medium" style={{ color: "var(--gap-high)" }}>shortage</span>}
                  </span>
                  <MiniBar places={r.places} />
                </li>
              ))}
          </ul>
        </section>
      ))}
    </>
  );
}
