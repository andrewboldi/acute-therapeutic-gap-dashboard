import { useMemo, useState } from "react";
import { FilterInput, PageHeader, Section } from "../components/ui";
import type { IngredientEntry } from "../lib/chain";
import { ingredientName, plural } from "../lib/names";
import { to, useTitle } from "../lib/router";
import { ingredientEntries, supply } from "../lib/supply";

const KIND: Record<string, string> = {
  chemical: "chemical",
  protein: "protein",
  polymer: "polymer",
  mixture: "mixture",
  structurallyDiverse: "natural material",
  nucleicAcid: "nucleic acid",
};

function List({ items, count }: { items: IngredientEntry[]; count: (e: IngredientEntry) => number }) {
  const [limit, setLimit] = useState(60);
  return (
    <>
      <ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {items.slice(0, limit).map((e) => {
          const kind = e.unii ? KIND[supply.substances[e.unii]?.class ?? ""] : undefined;
          return (
            <li key={e.key} className="flex items-baseline justify-between gap-3 border-b border-rule py-1.5">
              <a className="plain min-w-0 truncate" href={to.ingredient(e.key)} title={ingredientName(e.name)}>
                {ingredientName(e.name)}
              </a>
              <span className="shrink-0 text-sm text-fg3 w-narrow">
                {kind ? `${kind}, ` : ""}
                {plural(count(e), "drug")}
              </span>
            </li>
          );
        })}
      </ul>
      {items.length > limit && (
        <button type="button" className="mt-4 text-cobalt hover:underline" onClick={() => setLimit((l) => l + 300)}>
          Show more ({items.length - limit} left)
        </button>
      )}
    </>
  );
}

export function Ingredients() {
  useTitle("Ingredients");
  const [q, setQ] = useState("");
  const all = useMemo(() => [...ingredientEntries().values()], []);
  const needle = q.trim().toLowerCase();
  const match = (e: IngredientEntry) => !needle || e.name.toLowerCase().includes(needle) || e.unii?.toLowerCase() === needle;
  const active = all
    .filter((e) => e.active.length > 0 && match(e))
    .sort((a, b) => b.active.length - a.active.length || a.name.localeCompare(b.name));
  const inactive = all
    .filter((e) => e.inactive.length > 0 && match(e))
    .sort((a, b) => b.inactive.length - a.inactive.length || a.name.localeCompare(b.name));

  return (
    <>
      <PageHeader title="Ingredients">
        <p>
          Every ingredient FDA labels list for these drugs: the active ingredients that do the work, and the inactive
          ones that carry them. Open one to see what it is, who supplies it, and which drugs depend on it.
        </p>
      </PageHeader>
      <div className="mb-2 w-full max-w-md">
        <FilterInput value={q} onChange={setQ} placeholder="Filter by name or UNII" label="Filter ingredients" />
      </div>
      <Section title="Active ingredients" aside={plural(active.length, "ingredient")}>
        {active.length ? <List items={active} count={(e) => e.active.length} /> : <p className="text-fg3">None match.</p>}
      </Section>
      <Section title="Inactive ingredients" aside={`${plural(inactive.length, "ingredient")}, most widely used first`}>
        {inactive.length ? <List items={inactive} count={(e) => e.inactive.length} /> : <p className="text-fg3">None match.</p>}
      </Section>
    </>
  );
}
