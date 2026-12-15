import { useMemo, useState } from "react";
import { MiniBar, RegionLegend } from "../components/CountryBar";
import { FilterInput, PageHeader } from "../components/ui";
import { drugsByInn } from "../lib/drugs";
import { cap, plural } from "../lib/names";
import { to, useTitle } from "../lib/router";
import { drugUses, supply, tiersOf } from "../lib/supply";

type Sort = "name" | "conditions" | "suppliers";

export function Drugs() {
  useTitle("Drugs");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("conditions");
  const all = useMemo(() => {
    const inns = [...new Set([...Object.keys(supply.drugs), ...drugsByInn.keys()])];
    return inns.map((inn) => {
      const t = tiersOf(inn);
      return {
        inn,
        uses: drugUses(inn).length,
        active: t?.active.places ?? [],
        activeN: t?.active.firmCount ?? 0,
        finished: t?.finished.places ?? [],
        brands: drugsByInn.get(inn)?.brands.map((b) => b.brand_name.toLowerCase()) ?? [],
      };
    });
  }, []);

  const needle = q.trim().toLowerCase();
  const shown = all
    .filter((d) => !needle || d.inn.includes(needle) || d.brands.some((b) => b.includes(needle)))
    .sort((a, b) =>
      sort === "name"
        ? a.inn.localeCompare(b.inn)
        : sort === "conditions"
          ? b.uses - a.uses || a.inn.localeCompare(b.inn)
          : b.activeN - a.activeN || a.inn.localeCompare(b.inn),
    );

  const SortButton = ({ k, children }: { k: Sort; children: string }) => (
    <button
      type="button"
      onClick={() => setSort(k)}
      aria-pressed={sort === k}
      className={`rounded px-2 py-0.5 text-sm ${sort === k ? "bg-fg font-semibold" : "text-cobalt hover:underline"}`}
      style={sort === k ? { color: "var(--paper)" } : undefined}
    >
      {children}
    </button>
  );

  return (
    <>
      <PageHeader title="Drugs">
        <p>
          Every drug in the treatments here, {plural(all.length, "drug")} in all, with where its active ingredient and the
          finished medicine come from.
        </p>
      </PageHeader>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="w-full max-w-md">
          <FilterInput value={q} onChange={setQ} placeholder="Filter by drug or brand name" label="Filter drugs" />
        </div>
        <div className="flex items-center gap-1 text-sm text-fg3">
          Sort by <SortButton k="conditions">conditions</SortButton>
          <SortButton k="suppliers">suppliers</SortButton>
          <SortButton k="name">name</SortButton>
        </div>
      </div>
      <div className="mb-2 flex justify-end">
        <RegionLegend />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left">
          <thead className="text-sm text-fg3">
            <tr className="border-b border-rule">
              <th className="py-2 pr-4 font-medium">Drug</th>
              <th className="py-2 pr-4 font-medium">Conditions</th>
              <th className="w-[26%] py-2 pr-4 font-medium">Active ingredient from</th>
              <th className="w-[26%] py-2 font-medium">Finished drug made in</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((d) => (
              <tr key={d.inn} className="border-b border-rule">
                <td className="py-2 pr-4">
                  <a className="plain font-semibold" href={to.drug(d.inn)}>
                    {cap(d.inn)}
                  </a>
                </td>
                <td className="py-2 pr-4 num text-fg2">{d.uses || ""}</td>
                <td className="py-2 pr-4">
                  <MiniBar places={d.active} />
                </td>
                <td className="py-2">
                  <MiniBar places={d.finished} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown.length === 0 && <p className="mt-4 text-fg3">No drug matches "{q.trim()}".</p>}
    </>
  );
}
