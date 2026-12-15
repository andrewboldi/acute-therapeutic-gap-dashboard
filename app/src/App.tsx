import { useEffect, useRef } from "react";
import { Search } from "./components/Search";
import { dashboard } from "./lib/data";
import { type Route, sameSection, useRoute } from "./lib/router";
import { supply } from "./lib/supply";
import { About } from "./pages/About";
import { ConditionPage } from "./pages/Condition";
import { Conditions } from "./pages/Conditions";
import { Countries } from "./pages/Countries";
import { CountryPage } from "./pages/Country";
import { DrugPage } from "./pages/Drug";
import { Drugs } from "./pages/Drugs";
import { Gaps } from "./pages/Gaps";
import { Home } from "./pages/Home";
import { IngredientPage } from "./pages/Ingredient";
import { Ingredients } from "./pages/Ingredients";
import { NotFound } from "./pages/NotFound";

const NAV: { page: Route["page"]; label: string; href: string }[] = [
  { page: "conditions", label: "Conditions", href: "#/conditions" },
  { page: "drugs", label: "Drugs", href: "#/drugs" },
  { page: "ingredients", label: "Ingredients", href: "#/ingredients" },
  { page: "countries", label: "Countries", href: "#/countries" },
  { page: "gaps", label: "Treatment gaps", href: "#/gaps" },
  { page: "about", label: "About the data", href: "#/about" },
];

const REPO = "https://github.com/andrewboldi/acute-therapeutic-gap-dashboard";

function Page({ route }: { route: Route }) {
  switch (route.page) {
    case "home":
      return <Home />;
    case "conditions":
      return <Conditions />;
    case "condition":
      return <ConditionPage key={route.id} id={route.id} stratum={route.stratum} />;
    case "drugs":
      return <Drugs />;
    case "drug":
      return <DrugPage key={route.inn} inn={route.inn} />;
    case "ingredients":
      return <Ingredients />;
    case "ingredient":
      return <IngredientPage key={route.key} ingredientKey={route.key} />;
    case "countries":
      return <Countries />;
    case "country":
      return <CountryPage key={route.iso} iso={route.iso} />;
    case "gaps":
      return <Gaps tab={route.tab} />;
    case "about":
      return <About />;
    default:
      return <NotFound />;
  }
}

function Wordmark() {
  return (
    <a href="#/" className="plain inline-flex items-center gap-2.5 shrink-0" aria-label="Upstream, home">
      <svg width="30" height="12" viewBox="0 0 30 12" aria-hidden>
        <line x1="5" y1="6" x2="25" y2="6" stroke="var(--fg)" strokeWidth="2" />
        <circle cx="5" cy="6" r="4" fill="#d99a1e" />
        <circle cx="15" cy="6" r="4" fill="var(--cobalt)" />
        <circle cx="25" cy="6" r="4" fill="var(--fg)" />
      </svg>
      <span className="text-xl font-extrabold w-expanded tracking-tight">Upstream</span>
    </a>
  );
}

export function App() {
  const route = useRoute();
  const main = useRef<HTMLElement>(null);

  // Move focus to the page on navigation, so keyboard and screen-reader users land on it.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    main.current?.focus({ preventScroll: true });
  }, [route]);

  return (
    <div className="flex min-h-screen flex-col">
      <button
        type="button"
        onClick={() => main.current?.focus()}
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2"
      >
        Skip to content
      </button>
      <header className="top-0 z-30 border-b md:sticky border-rule bg-paper/95 backdrop-blur supports-[backdrop-filter]:bg-paper/85">
        <div className="mx-auto flex max-w-page flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3 md:px-8">
          <Wordmark />
          <nav aria-label="Sections" className="order-3 -mx-1 flex w-full flex-wrap gap-x-1 gap-y-0.5 md:order-none md:w-auto md:flex-nowrap">
            {NAV.map((n) => {
              const current = sameSection(route, n.page);
              return (
                <a
                  key={n.page}
                  href={n.href}
                  aria-current={current ? "page" : undefined}
                  className={`plain whitespace-nowrap rounded px-2 py-1 text-[15px] ${
                    current ? "bg-sunk font-semibold text-fg" : "text-fg2"
                  }`}
                >
                  {n.label}
                </a>
              );
            })}
          </nav>
          <div className="ml-auto w-44 sm:w-64">
            {route.page !== "home" && <Search />}
          </div>
        </div>
      </header>

      <main ref={main} tabIndex={-1} className="mx-auto w-full max-w-page flex-1 px-5 pb-16 outline-none md:px-8">
        <Page route={route} />
      </main>

      <footer className="border-t border-rule bg-sunk">
        <div className="mx-auto grid max-w-page gap-6 px-5 py-8 text-sm text-fg2 md:grid-cols-[2fr_1fr] md:px-8">
          <p className="max-w-prose">
            Built from public records: FDA's establishment registry, drug listings, product labels and substance
            registry, PubChem, and a curated set of treatment comparisons. US market only. Every fact links to
            where it came from; where the records are silent, the page says so.{" "}
            <a href="#/about">How this was made</a>
          </p>
          <div className="space-y-1 md:text-right">
            <div>Supply records {supply.meta.generated}</div>
            <div>Treatment data {dashboard.generated.slice(0, 10)}</div>
            <div>
              <a href={REPO} target="_blank" rel="noreferrer">
                Source code and data
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
