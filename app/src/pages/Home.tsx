import { ChainStrand } from "../components/ChainStrand";
import { Swatch } from "../components/CountryBar";
import { Search } from "../components/Search";
import { Quote, Section } from "../components/ui";
import { tcrsByDisease } from "../lib/chain";
import { dashboard } from "../lib/data";
import { cap, plural } from "../lib/names";
import { to, useTitle } from "../lib/router";
import { countryEntries, countryName, drugUses, ingredientEntries, overview, supply, tiersOf } from "../lib/supply";
import { WhereStepsHappen } from "./Countries";

/** The drug the hero follows: heparin when its chain is complete, else the best-documented one. */
function featured(): string | null {
  const complete = (inn: string) => {
    const t = tiersOf(inn);
    return !!t && t.source.names.length > 0 && t.active.firmCount > 0 && t.finished.firmCount > 0;
  };
  if (complete("heparin")) return "heparin";
  const best = Object.values(supply.drugs)
    .filter((d) => complete(d.inn))
    .sort((a, b) => b.fda.products - a.fda.products)[0];
  return best?.inn ?? null;
}

function Hero() {
  const inn = featured();
  const chain = inn ? supply.drugs[inn] : undefined;
  const quote = chain?.made.label[0];
  const uses = inn ? drugUses(inn) : [];
  const byId = new Map(dashboard.ontology.map((n) => [n.id, n.name]));
  return (
    <section className="pt-10 pb-12 md:pt-16">
      <h1 className="max-w-4xl text-5xl font-extrabold leading-[0.98] tracking-[-0.015em] w-expanded md:text-7xl">
        Where medicines come from
      </h1>
      <p className="mt-6 max-w-2xl text-xl text-fg2">
        Pick a condition. See the drugs that treat it, what each one is made from, and the countries where every step
        happens, from FDA's own records.
      </p>
      <div className="mt-8 max-w-xl">
        <Search large />
      </div>

      {inn && chain && (
        <div className="mt-14">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h2 className="text-2xl font-bold w-semi">
              Follow one: <a className="plain" href={to.drug(inn)}>{inn}</a>
            </h2>
            {uses.length > 0 && (
              <p className="text-[15px] text-fg3">
                Used here for{" "}
                {uses.slice(0, 2).map((u, i) => (
                  <span key={u.diseaseId}>
                    {i > 0 && " and "}
                    <a href={to.condition(u.diseaseId)}>{byId.get(u.diseaseId)}</a>
                  </span>
                ))}
                {uses.length > 2 ? `, and ${uses.length - 2} more` : ""}
              </p>
            )}
          </div>
          <div className="rounded-md border border-rule bg-surface px-5 py-7 md:px-8">
            <ChainStrand inn={inn} variant="hero" />
          </div>
          {quote && (
            <div className="mt-6 max-w-2xl">
              <Quote text={quote.text} source={`FDA label for ${inn}, on DailyMed`} url={quote.url} />
            </div>
          )}
          <p className="mt-5">
            <a href={to.drug(inn)}>See every site, supplier and ingredient for {inn}</a>
          </p>
        </div>
      )}
    </section>
  );
}

function ThinLinks() {
  const { oneFirm, oneCountry } = overview().concentration;
  if (oneFirm.length === 0 && oneCountry.length === 0) return null;
  const byCountry = new Map<string, string[]>();
  for (const c of oneCountry) byCountry.set(c.iso!, [...(byCountry.get(c.iso!) ?? []), c.inn]);
  return (
    <Section title="Thin links" aside="Active ingredients with one supplier, or all suppliers in one country">
      <p className="mb-6 max-w-prose text-fg2">
        Counting the firms that labels name as making a drug's active ingredient, plus the firms registered with FDA
        to supply it. Fewer firms on record does not prove fewer firms in use, but it shows where a single plant or
        export ban could cut supply.
      </p>
      <div className="grid gap-10 md:grid-cols-2">
        <div>
          <h3 className="mb-1 text-lg font-bold w-semi">One firm on record</h3>
          <p className="mb-3 text-sm text-fg3">{plural(oneFirm.length, "drug")}</p>
          <ul className="space-y-1 text-[15px]">
            {oneFirm.slice(0, 14).map((c) => (
              <li key={c.inn} className="flex items-center gap-2">
                <Swatch iso={c.iso} size={9} />
                <a className="plain" href={to.drug(c.inn)}>
                  {cap(c.inn)}
                </a>
                <span className="text-fg3">{c.iso ? countryName(c.iso) : "country not given"}</span>
              </li>
            ))}
          </ul>
          {oneFirm.length > 14 && <p className="mt-2 text-sm text-fg3">and {oneFirm.length - 14} more, in the drug list</p>}
        </div>
        <div>
          <h3 className="mb-1 text-lg font-bold w-semi">Several firms, one country</h3>
          <p className="mb-3 text-sm text-fg3">{plural(oneCountry.length, "drug")}</p>
          <ul className="space-y-3 text-[15px]">
            {[...byCountry]
              .sort((a, b) => b[1].length - a[1].length)
              .map(([iso, inns]) => (
                <li key={iso}>
                  <div className="flex items-center gap-2 font-semibold">
                    <Swatch iso={iso} size={9} />
                    <a className="plain" href={to.country(iso)}>
                      {countryName(iso)}
                    </a>
                    <span className="font-normal text-fg3">{inns.length}</span>
                  </div>
                  <div className="text-fg2 w-narrow">
                    {inns.slice(0, 10).map((inn, i) => (
                      <span key={inn}>
                        {i > 0 && ", "}
                        <a className="plain" href={to.drug(inn)}>
                          {inn}
                        </a>
                      </span>
                    ))}
                    {inns.length > 10 ? `, and ${inns.length - 10} more` : ""}
                  </div>
                </li>
              ))}
          </ul>
        </div>
      </div>
    </Section>
  );
}

function Browse() {
  const items = [
    { href: "#/conditions", n: tcrsByDisease(dashboard).size, label: "conditions", note: "grouped by organ system" },
    { href: "#/drugs", n: new Set(Object.keys(supply.drugs)).size, label: "drugs", note: "with where each step happens" },
    { href: "#/ingredients", n: ingredientEntries().size, label: "ingredients", note: "active and inactive" },
    { href: "#/countries", n: countryEntries().size, label: "countries", note: "and what depends on each" },
  ];
  return (
    <Section title="Browse everything">
      <ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((i) => (
          <li key={i.href} className="border-t-2 border-fg py-3">
            <a className="plain block" href={i.href}>
              <span className="block text-4xl font-extrabold w-expanded num">{i.n.toLocaleString("en-US")}</span>
              <span className="block text-lg font-semibold">{cap(i.label)}</span>
              <span className="block text-sm text-fg3">{i.note}</span>
            </a>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function Home() {
  useTitle(null);
  return (
    <>
      <Hero />
      <Section title="Where each step happens, across every drug">
        <WhereStepsHappen />
      </Section>
      <ThinLinks />
      <Browse />
    </>
  );
}
