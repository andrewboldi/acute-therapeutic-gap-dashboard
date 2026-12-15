import { CountryBar, Swatch, orderPlaces } from "../components/CountryBar";
import { SubstanceFacts } from "../components/SubstanceFacts";
import { Clamped, Gap, PageHeader, Section } from "../components/ui";
import { groupPlaces, suppliersOfIngredient } from "../lib/chain";
import { dashboard } from "../lib/data";
import { cap, firmName, ingredientName, plural } from "../lib/names";
import { to, useTitle } from "../lib/router";
import { nodesById } from "../lib/selectors";
import { countryName, drugUses, ingredientEntries, supply } from "../lib/supply";
import { ConditionRow } from "./Country";
import { NotFound } from "./NotFound";

export function IngredientPage({ ingredientKey }: { ingredientKey: string }) {
  const e = ingredientEntries().get(ingredientKey);
  const sub = supply.substances[ingredientKey];
  const name = e?.name ?? sub?.name ?? null;
  useTitle(name ? cap(ingredientName(name)) : null);
  if (!name) return <NotFound what="ingredient" />;

  const suppliers = e && e.active.length > 0 ? suppliersOfIngredient(supply, ingredientKey) : [];
  const active = suppliers.filter((s) => s.kind === "active");
  const places = groupPlaces(active.map((s) => ({ iso: s.country, firm: { name: s.firm, basis: "registered" as const } })));
  const crude = groupPlaces(
    suppliers.filter((s) => s.kind === "crude").map((s) => ({ iso: s.country, firm: { name: s.firm, basis: "registered" as const } })),
  );

  // conditions that depend on it through any drug, active or inactive
  const byId = nodesById(dashboard);
  const conditions = new Map<string, Set<string>>();
  for (const u of [...(e?.active ?? []), ...(e?.inactive ?? [])]) {
    for (const use of drugUses(u.inn)) {
      const set = conditions.get(use.diseaseId) ?? new Set();
      set.add(u.inn);
      conditions.set(use.diseaseId, set);
    }
  }

  return (
    <>
      <PageHeader crumbs={[{ label: "Ingredients", href: "#/ingredients" }]} title={cap(ingredientName(name))}>
        <p>
          {e && e.active.length > 0 && <>The active ingredient in {plural(e.active.length, "drug")} here. </>}
          {e && e.inactive.length > 0 && <>An inactive ingredient in {plural(e.inactive.length, "drug")}. </>}
        </p>
      </PageHeader>

      <Section title="What it is" aside="From FDA's substance registry">
        {e?.unii || sub ? <SubstanceFacts unii={(e?.unii ?? sub?.unii)!} /> : <Gap>FDA's labels gave no UNII code for this ingredient, so its registry record is unknown here.</Gap>}
      </Section>

      {e && e.active.length > 0 && (
        <Section title="Who supplies it" aside="Firms registered with FDA to make it in bulk">
          {places.length > 0 ? (
            <div className="space-y-6">
              <div className="max-w-2xl">
                <CountryBar places={places} height={12} labels={4} />
              </div>
              <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                {orderPlaces(places).map((p) => (
                  <li key={p.iso ?? "unknown"}>
                    <div className="mb-1 flex items-center gap-2 font-semibold">
                      <Swatch iso={p.iso} />
                      {p.iso ? (
                        <a className="plain" href={to.country(p.iso)}>
                          {countryName(p.iso)}
                        </a>
                      ) : (
                        "Country not given"
                      )}
                      <span className="font-normal text-fg3">{p.firms.length}</span>
                    </div>
                    <ul className="text-[15px] text-fg2 w-narrow">
                      {p.firms.map((f) => (
                        <li key={f.name}>{firmName(f.name)}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <Gap>No firm is registered with FDA to supply it in bulk.</Gap>
          )}
          {crude.length > 0 && (
            <div className="mt-8">
              <h3 className="mb-2 font-semibold">Registered to supply its crude form</h3>
              <div className="max-w-2xl">
                <CountryBar places={crude} labels={4} />
              </div>
            </div>
          )}
        </Section>
      )}

      {e && e.active.length > 0 && (
        <Section title="Drugs it is the active ingredient of">
          <Clamped items={e.active} limit={24} className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
            {(u) => (
              <li key={u.inn} className="flex items-baseline justify-between gap-3 border-b border-rule py-1.5">
                <a className="plain font-semibold" href={to.drug(u.inn)}>
                  {cap(u.inn)}
                </a>
                <span className="text-sm text-fg3">in {u.products} of {plural(u.of, "product")}</span>
              </li>
            )}
          </Clamped>
        </Section>
      )}

      {e && e.inactive.length > 0 && (
        <Section title="Drugs it is an inactive ingredient of">
          <Clamped items={e.inactive} limit={24} className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
            {(u) => (
              <li key={u.inn} className="flex items-baseline justify-between gap-3 border-b border-rule py-1.5">
                <a className="plain" href={to.drug(u.inn)}>
                  {cap(u.inn)}
                </a>
                <span className="text-sm text-fg3">in {u.products} of {plural(u.of, "product")}</span>
              </li>
            )}
          </Clamped>
        </Section>
      )}

      {conditions.size > 0 && (
        <Section title="Conditions that depend on it" aside="Through any drug that contains it">
          <Clamped
            items={[...conditions]
              .map(([id, inns]) => ({ id, name: byId.get(id)?.name ?? id, inns: [...inns] }))
              .sort((a, b) => a.name.localeCompare(b.name))}
            limit={24}
            className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3"
          >
            {(c) => <ConditionRow key={c.id} id={c.id} name={c.name} inns={c.inns} />}
          </Clamped>
        </Section>
      )}
    </>
  );
}
