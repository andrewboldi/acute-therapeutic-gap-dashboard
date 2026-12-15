import type { ActiveComponent, DrugChain, StartingMaterial, Supplier } from "@acute/shared";
import { ChainStrand } from "../components/ChainStrand";
import { Swatch, orderPlaces } from "../components/CountryBar";
import { SubstanceFacts } from "../components/SubstanceFacts";
import { Gap, PageHeader, Quote, Section, Stat, StructureImage } from "../components/ui";
import { type Firm, type Place, type Role, groupPlaces, ingredientKey } from "../lib/chain";
import { dashboard } from "../lib/data";
import { drugsByInn } from "../lib/drugs";
import { groupByQuote } from "../lib/materials";
import { brandNames, cap, chemicalName, firmName, formName, ingredientName, listJoin, materialName, plural } from "../lib/names";
import { opsInWords, opsRank } from "../lib/ops";
import { to, useTitle } from "../lib/router";
import { nodesById } from "../lib/selectors";
import { chainOf, countryName, drugUses, supply } from "../lib/supply";
import { NotFound } from "./NotFound";

const ROLE_WORD: Record<Role, string> = {
  frontier: "standard of care",
  generic: "generic option",
  emerging: "in trials",
};

function Treats({ inn }: { inn: string }) {
  const uses = drugUses(inn);
  if (uses.length === 0) return null;
  const byId = nodesById(dashboard);
  return (
    <p className="text-base text-fg2">
      Used for{" "}
      {uses.map((u, i) => (
        <span key={u.diseaseId}>
          {i > 0 && (i === uses.length - 1 ? " and " : ", ")}
          <a href={to.condition(u.diseaseId, u.strata[0] ?? 0)}>{byId.get(u.diseaseId)?.name ?? u.diseaseId}</a>
          <span className="text-fg3"> ({u.roles.map((r) => ROLE_WORD[r]).join(", ")})</span>
        </span>
      ))}
      .
    </p>
  );
}

/** Firms grouped under their country, countries in region order. */
function PlacesList({ places, detail }: { places: Place[]; detail?: (f: Firm) => React.ReactNode }) {
  return (
    <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
      {orderPlaces(places).map((p) => (
        <li key={p.iso ?? "unknown"} className="min-w-0">
          <div className="mb-1 flex items-center gap-2 font-semibold">
            <Swatch iso={p.iso} />
            {p.iso ? (
              <a className="plain" href={to.country(p.iso)}>
                {countryName(p.iso)}
              </a>
            ) : (
              <span className="text-fg2">Country not given</span>
            )}
            <span className="font-normal text-fg3">{p.firms.length}</span>
          </div>
          <ul className="space-y-0.5 text-[15px] text-fg2 w-narrow">
            {p.firms.map((f) => (
              <li key={f.name}>
                {firmName(f.name)}
                {detail?.(f)}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

function supplierPlaces(suppliers: Supplier[], kind: Supplier["kind"]): { places: Place[]; listed: Map<string, string[]> } {
  const listed = new Map<string, string[]>();
  const rows = suppliers.filter((s) => s.kind === kind);
  for (const s of rows) listed.set(s.firm, s.listed);
  return {
    places: groupPlaces(rows.map((s) => ({ iso: s.country, firm: { name: s.firm, basis: "registered" as const } }))),
    listed,
  };
}

function ListedAs({ names, common }: { names: string[] | undefined; common: string }) {
  const other = (names ?? []).filter((n) => n.toLowerCase() !== common.toLowerCase());
  if (other.length === 0) return null;
  return <span className="text-fg3">, listed as {other.map((n) => `"${n}"`).join(", ")}</span>;
}

const MATERIAL_ROLE: Record<StartingMaterial["role"], string> = {
  "starting material": "starting material",
  reagent: "reagent",
  intermediate: "intermediate",
  "biological source": "biological source",
  "resolving agent": "resolving agent",
  other: "used in making it",
};

function materialLabel(m: StartingMaterial): string {
  const name = chemicalName(m.name);
  return m.role === "biological source" ? cap(name) : name;
}

function NamedMaterials({ materials }: { materials: StartingMaterial[] }) {
  return (
    <div>
      <h3 className="mb-1 font-semibold">Materials named in the sources</h3>
      <p className="mb-4 max-w-prose text-sm text-fg3">
        Each name appears, word for word, in the passage below it.
      </p>
      <ul className="max-w-prose space-y-6">
        {groupByQuote(materials).map((g) => (
          <li key={g.url + g.quote}>
            <ul className="mb-2 space-y-0.5">
              {g.items.map((m) => (
                <li key={m.role + m.name} className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-semibold">{materialLabel(m)}</span>
                  <span className="text-sm text-fg3">{MATERIAL_ROLE[m.role]}</span>
                </li>
              ))}
            </ul>
            <Quote text={g.quote} source={g.source} url={g.url} marks={g.items.map((m) => m.name)} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function MadeFrom({ chain }: { chain: DrugChain }) {
  const { made } = chain;
  const registry = chain.components.flatMap((c) =>
    [...c.forms.map((f) => f.unii), c.moietyUnii]
      .filter((u): u is string => !!u)
      .map((u) => supply.substances[u])
      .filter((s) => s && (s.parent || s.organism)),
  );
  const seenRegistry = new Set<string>();
  const registryRows = registry.filter((s) => s && !seenRegistry.has(s.unii) && seenRegistry.add(s.unii));
  const crude = supplierPlaces(
    chain.components.flatMap((c) => c.suppliers),
    "crude",
  );
  const notes = made.notes.filter((n) => !n.citationOnly);
  // Label sentences already shown as the source of a named material are not repeated.
  const squash = (t: string) => t.replace(/\s+/g, " ");
  const labels = made.label.filter(
    (l) => !made.startingMaterials.some((m) => m.url === l.url && squash(l.text).includes(m.quote)),
  );
  const citing = made.notes.filter((n) => n.citationOnly);
  const nothing =
    registryRows.length === 0 &&
    made.label.length === 0 &&
    made.startingMaterials.length === 0 &&
    crude.places.length === 0 &&
    made.notes.length === 0;

  return (
    <Section title="Made from" aside="What the active ingredient is made from, in the sources' own words">
      {nothing && (
        <Gap>
          None of the sources we read name what {chain.inn} is made from: not FDA's substance registry, its labels,
          or PubChem's manufacturing notes.
        </Gap>
      )}
      <div className="space-y-8">
        {registryRows.length > 0 && (
          <div>
            <h3 className="mb-2 font-semibold">FDA's substance registry</h3>
            <ul className="space-y-1 text-[15px]">
              {registryRows.map((s) => (
                <li key={s!.unii}>
                  <a href={to.ingredient(s!.unii)}>{cap(ingredientName(s!.name))}</a>:{" "}
                  {s!.parent ? `made from ${materialName(s!.parent.name)}` : ""}
                  {s!.organism ? `from ${[materialName(s!.organism), ...s!.parts.map((p) => p.toLowerCase())].join(", ")}` : ""}
                  {s!.sourceType ? <span className="text-fg3"> (source: {s!.sourceType.toLowerCase()})</span> : null}
                </li>
              ))}
            </ul>
          </div>
        )}

        {made.startingMaterials.length > 0 && <NamedMaterials materials={made.startingMaterials} />}

        {labels.length > 0 && (
          <div>
            <h3 className="mb-3 font-semibold">What the labels say</h3>
            <div className="max-w-prose space-y-4">
              {labels.map((l) => (
                <Quote key={l.url + l.text} text={l.text} source="FDA label on DailyMed" url={l.url} />
              ))}
            </div>
          </div>
        )}

        {crude.places.length > 0 && (
          <div>
            <h3 className="mb-1 font-semibold">Registered to supply the crude material</h3>
            <p className="mb-3 max-w-prose text-sm text-fg3">
              Firms listed with FDA as supplying an unpurified form, which is refined into the active ingredient.
            </p>
            <PlacesList places={crude.places} detail={(f) => <ListedAs names={crude.listed.get(f.name)} common="" />} />
          </div>
        )}

        {(notes.length > 0 || citing.length > 0 || made.patents.length > 0) && (
          <details className="group">
            <summary className="flex flex-wrap items-baseline gap-x-3">
              <h3 className="font-semibold">How it is made, from reference books</h3>
              <span className="text-sm text-cobalt">
                <span className="group-open:hidden">Show {plural(notes.length + citing.length, "note")}</span>
                <span className="hidden group-open:inline">Hide</span>
              </span>
            </summary>
            <div className="mt-3 max-w-prose space-y-5">
              {notes.map((n) => (
                <Quote key={n.text} text={n.text} source={`${n.source}, via PubChem (${n.about})`} url={n.url ?? n.pubchemUrl} />
              ))}
              {citing.length > 0 && (
                <p className="text-sm text-fg2">
                  {plural(citing.length, "more note")} only cite where a synthesis was published.{" "}
                  <a href={citing[0]!.pubchemUrl} target="_blank" rel="noreferrer">
                    Read them on PubChem
                  </a>
                </p>
              )}
              {made.patents.length > 0 && (
                <p className="text-sm text-fg2">
                  Patents cited:{" "}
                  {made.patents.map((p, i) => (
                    <span key={p.number}>
                      {i > 0 && ", "}
                      <a href={p.url} target="_blank" rel="noreferrer">
                        {p.number}
                      </a>
                    </span>
                  ))}
                </p>
              )}
            </div>
          </details>
        )}
      </div>
    </Section>
  );
}

function ComponentBlock({ chain, c }: { chain: DrugChain; c: ActiveComponent }) {
  const active = supplierPlaces(c.suppliers, "active");
  const further = supplierPlaces(c.suppliers, "further_processing");
  const multi = chain.components.length > 1;
  return (
    <div className="space-y-6">
      {multi && <h3 className="text-xl font-bold w-semi">{cap(ingredientName(c.moiety))}</h3>}
      {c.forms.length === 0 ? (
        <Gap>No FDA label we read lists this ingredient's exact form.</Gap>
      ) : (
        <div className="space-y-6">
          {c.forms.map((f) => (
            <div key={f.name}>
              <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
                <h4 className="text-lg font-semibold">
                  <a className="plain" href={to.ingredient(ingredientKey(f.unii, f.name))}>
                    {cap(ingredientName(f.name))}
                  </a>
                </h4>
                <span className="text-sm text-fg3">
                  in {f.products} of {plural(chain.fda.products, "product")}
                </span>
              </div>
              {f.unii ? <SubstanceFacts unii={f.unii} /> : <Gap>FDA gave no UNII for this form.</Gap>}
            </div>
          ))}
        </div>
      )}
      {active.places.length > 0 ? (
        <div>
          <h4 className="mb-1 font-semibold">Registered to supply it</h4>
          <p className="mb-3 max-w-prose text-sm text-fg3">
            Firms listed with FDA as making this ingredient in bulk for drugs sold in the US. Being listed does not
            show which firm a given product buys from.
          </p>
          <PlacesList places={active.places} detail={(f) => <ListedAs names={active.listed.get(f.name)} common={c.forms[0]?.name ?? ""} />} />
        </div>
      ) : (
        <Gap>No firm is registered with FDA to supply this ingredient in bulk.</Gap>
      )}
      {further.places.length > 0 && (
        <div>
          <h4 className="mb-1 font-semibold">Registered to supply it for further processing</h4>
          <PlacesList places={further.places} detail={(f) => <ListedAs names={further.listed.get(f.name)} common="" />} />
        </div>
      )}
    </div>
  );
}

function ActiveIngredient({ chain }: { chain: DrugChain }) {
  const apiSites = chain.sites.filter((s) => s.ops.includes("API MANUFACTURE"));
  const apiPlaces = groupPlaces(
    apiSites.map((s) => ({
      iso: supply.sites[s.duns]?.country ?? null,
      firm: { name: supply.sites[s.duns]?.name ?? `D-U-N-S ${s.duns}`, basis: "label" as const },
    })),
  );
  const blend = supplierPlaces(chain.blendSuppliers, "active");
  return (
    <Section title="Active ingredient" aside="The substance that does the work, and who makes it">
      <div className="space-y-10">
        {apiPlaces.length > 0 && (
          <div>
            <h3 className="mb-1 font-semibold">Named on labels as making it</h3>
            <p className="mb-3 max-w-prose text-sm text-fg3">
              The strongest evidence here: a product label names this site as manufacturing the active ingredient.
            </p>
            <PlacesList places={apiPlaces} />
          </div>
        )}
        {chain.components.map((c) => (
          <ComponentBlock key={c.moiety} chain={chain} c={c} />
        ))}
        {blend.places.length > 0 && (
          <div>
            <h3 className="mb-1 font-semibold">Registered to supply the combination ready-mixed</h3>
            <PlacesList places={blend.places} detail={(f) => <ListedAs names={blend.listed.get(f.name)} common="" />} />
          </div>
        )}
      </div>
    </Section>
  );
}

function FinishedDrug({ chain }: { chain: DrugChain }) {
  const sites = [...chain.sites].sort((a, b) => opsRank(a.ops) - opsRank(b.ops) || b.labels - a.labels);
  const maxShare = Math.max(1, chain.inactiveProducts);
  return (
    <Section title="Finished drug" aside="Where the medicine is made, and what else is in it">
      <div className="space-y-10">
        {chain.forms.length > 0 && (
          <div>
            <h3 className="mb-2 font-semibold">Forms it comes in</h3>
            <p className="text-[15px] text-fg2">
              {listJoin(chain.forms.map((f) => `${formName(f.form)} (${f.products})`))}
            </p>
          </div>
        )}

        <div>
          <h3 className="mb-1 font-semibold">Sites named on its labels</h3>
          {sites.length === 0 ? (
            <Gap>
              None of the {plural(chain.fda.labelsRead, "label")} we read for {chain.inn} names a manufacturing site.
              Labels only sometimes list them.
            </Gap>
          ) : (
            <>
              <p className="mb-3 max-w-prose text-sm text-fg3">
                From {plural(chain.fda.labelsRead, "label")} read, one per FDA application;{" "}
                {chain.fda.labelsWithMakers} of them name sites.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[36rem] text-left text-[15px]">
                  <thead className="text-sm text-fg3">
                    <tr className="border-b border-rule">
                      <th className="py-2 pr-4 font-medium">Site</th>
                      <th className="py-2 pr-4 font-medium">Country</th>
                      <th className="py-2 pr-4 font-medium">What it does</th>
                      <th className="py-2 text-right font-medium">Labels</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sites.map((s) => {
                      const site = supply.sites[s.duns];
                      return (
                        <tr key={s.duns} className="border-b border-rule align-top">
                          <td className="py-2 pr-4 w-narrow">
                            {site ? firmName(site.name) : "Unregistered site"}
                            <span className="ml-2 text-xs text-fg3 num" title="The site's D-U-N-S number: one per physical plant">
                              {s.duns}
                            </span>
                          </td>
                          <td className="py-2 pr-4 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              <Swatch iso={site?.country ?? null} size={9} />
                              {site?.country ? (
                                <a className="plain" href={to.country(site.country)}>
                                  {countryName(site.country)}
                                </a>
                              ) : (
                                "Not given"
                              )}
                            </span>
                          </td>
                          <td className="py-2 pr-4 text-fg2">{opsInWords(s.ops)}</td>
                          <td className="py-2 text-right num">{s.labels}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        <div>
          <h3 className="mb-1 font-semibold">Inactive ingredients</h3>
          {chain.inactive.length === 0 ? (
            <Gap>No label we read lists inactive ingredients for {chain.inn}.</Gap>
          ) : (
            <>
              <p className="mb-3 max-w-prose text-sm text-fg3">
                What else goes into the {plural(chain.inactiveProducts, "product")} whose labels list ingredients, most common
                first.
              </p>
              <ul className="grid gap-x-8 gap-y-1.5 sm:grid-cols-2">
                {chain.inactive.map((i) => (
                  <li key={i.name} className="grid grid-cols-[1fr_5rem] items-center gap-3 text-[15px]">
                    <a className="plain truncate" href={to.ingredient(ingredientKey(i.unii, i.name))} title={ingredientName(i.name)}>
                      {ingredientName(i.name)}
                    </a>
                    <span className="flex items-center gap-2" title={`in ${i.products} of ${chain.inactiveProducts} products`}>
                      <span className="h-1.5 flex-1 rounded-full bg-sunk">
                        <span
                          className="block h-1.5 rounded-full bg-fg2"
                          style={{ width: `${Math.max(4, (100 * i.products) / maxShare)}%` }}
                        />
                      </span>
                      <span className="w-6 text-right text-xs text-fg3 num">{i.products}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </Section>
  );
}

function Sources({ chain }: { chain: DrugChain }) {
  return (
    <Section title="Where this page comes from">
      <ul className="max-w-prose space-y-1.5 text-[15px] text-fg2">
        <li>
          FDA's product directory lists {plural(chain.fda.products, "product")} under {plural(chain.fda.applications, "application")}{" "}
          from {plural(chain.fda.companies, "company", "companies")}:{" "}
          {chain.fda.queryUrls.map((u, i) => (
            <span key={u}>
              {i > 0 && ", "}
              <a href={u} target="_blank" rel="noreferrer">
                query {i + 1}
              </a>
            </span>
          ))}
          .
        </li>
        <li>
          We read {plural(chain.fda.labelsRead, "label")} on DailyMed, one per application, for sites and ingredients.
        </li>
        <li>
          Bulk suppliers come from FDA's list of unfinished drugs, and countries from FDA's establishment registry.{" "}
          <a href="#/about">More on method and limits</a>
        </li>
      </ul>
    </Section>
  );
}

export function DrugPage({ inn }: { inn: string }) {
  const chain = chainOf(inn);
  const entry = drugsByInn.get(inn);
  useTitle(chain || entry ? cap(inn) : null);
  if (!chain && !entry) return <NotFound what="drug" />;
  const brands = brandNames(entry?.brands.map((b) => b.brand_name) ?? [], inn);
  const drugStructure =
    entry?.structure && !chain?.components.some((c) => c.forms.some((f) => f.unii && supply.substances[f.unii]?.structure))
      ? `${import.meta.env.BASE_URL}structures/${inn.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}.svg`
      : null;

  return (
    <>
      <PageHeader crumbs={[{ label: "Drugs", href: "#/drugs" }]} title={cap(inn)}>
        <Treats inn={inn} />
        {chain?.combinedWith && (
          <p className="mt-2 text-base text-fg2">
            In the US it is sold only combined with other drugs:{" "}
            {listJoin(chain.combinedWith.slice(0, 6).map((m) => ingredientName(m)))}
            {chain.combinedWith.length > 6 ? `, and ${chain.combinedWith.length - 6} more` : ""}. The sites and inactive
            ingredients below are those of the combination products.
          </p>
        )}
        {brands.length > 0 && (
          <p className="mt-2 text-base text-fg3">
            Sold as {listJoin(brands.slice(0, 6))}
            {brands.length > 6 ? ` and ${brands.length - 6} more` : ""}
          </p>
        )}
      </PageHeader>

      {chain ? (
        <>
          <div className="mb-8 flex flex-wrap gap-x-10 gap-y-4">
            <Stat value={chain.fda.products} label="products in FDA's directory" />
            <Stat value={chain.fda.companies} label="companies selling it" />
            <Stat value={chain.fda.labelsRead} label="labels read" />
          </div>
          <div className="rounded-md border border-rule bg-surface px-5 py-6 md:px-8">
            <ChainStrand inn={inn} variant="full" />
          </div>
          {drugStructure && (
            <div className="mt-6">
              <StructureImage src={drugStructure} alt={`Structure of ${inn}`} size={196} />
            </div>
          )}
          <MadeFrom chain={chain} />
          <ActiveIngredient chain={chain} />
          <FinishedDrug chain={chain} />
          <Sources chain={chain} />
        </>
      ) : (
        <Section title="Supply chain">
          <Gap>
            FDA's product directory has no listing we could match to {inn}, so its makers and ingredients are unknown
            here. It may be sold outside the US only, be investigational, or be listed under another name.
          </Gap>
        </Section>
      )}
    </>
  );
}
