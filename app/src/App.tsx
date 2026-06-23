import { useMemo, useState } from "react";
import clsx from "clsx";
import type { TCR } from "@acute/shared";
import { CoverageBanner } from "./components/CoverageBanner";
import { DrugDetail } from "./components/DrugDetail";
import { dashboard } from "./lib/data";
import { filterLifestyle, lifestyleCount, nodesById } from "./lib/selectors";
import { DeepDive } from "./views/DeepDive";
import { DrugEncyclopedia } from "./views/DrugEncyclopedia";
import { FormularySimulator } from "./views/FormularySimulator";
import { GapLandscape } from "./views/GapLandscape";
import { MasterGrid } from "./views/MasterGrid";

type View = "grid" | "landscape" | "simulator" | "drugs";

const TABS: { id: View; label: string }[] = [
  { id: "grid", label: "Master Grid" },
  { id: "landscape", label: "Gap Landscape" },
  { id: "simulator", label: "Formulary Simulator" },
  { id: "drugs", label: "Drug Encyclopedia" },
];

export function App() {
  const [view, setView] = useState<View>("grid");
  const [selected, setSelected] = useState<TCR | null>(null);
  const [drugInn, setDrugInn] = useState<string | null>(null);
  const [showLifestyle, setShowLifestyle] = useState(false);
  const lifestyleN = lifestyleCount(dashboard);
  const dash = useMemo(() => filterLifestyle(dashboard, showLifestyle), [showLifestyle]);
  const byId = nodesById(dash);
  const empty = dash.tcrs.length === 0;

  return (
    <div className="min-h-full flex flex-col">
      <header className="border-b border-line px-4 py-3 sticky top-0 bg-ink/95 backdrop-blur z-30">
        <div className="flex items-baseline justify-between flex-wrap gap-2">
          <div>
            <h1 className="text-lg font-semibold">
              Acute Therapeutic Gap{" "}
              <span className="text-muted font-normal">· frontier vs generic</span>
            </h1>
            <p className="text-xs text-muted max-w-2xl">
              Acute, non-lifestyle-modifiable conditions where the frontier is a drug or procedure.
              Real, citation-backed data only — sparse but true.
            </p>
          </div>
          <nav className="flex gap-1" role="tablist" aria-label="Views">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={view === t.id}
                onClick={() => setView(t.id)}
                className={clsx(
                  "px-3 py-1.5 text-sm rounded transition-colors",
                  view === t.id ? "bg-panel2 text-text" : "text-muted hover:text-text",
                )}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <CoverageBanner coverage={dash.coverage} />
          {lifestyleN > 0 && (
            <button
              type="button"
              role="switch"
              aria-checked={showLifestyle}
              onClick={() => setShowLifestyle((v) => !v)}
              className="flex items-center gap-2 text-xs text-muted hover:text-text"
              title="Conditions whose real frontier is lifestyle/behavior (e.g. early T2DM → diet/fasting), not a drug"
            >
              <span
                className="w-8 h-4 rounded-full relative transition-colors flex-shrink-0"
                style={{ background: showLifestyle ? "var(--gap-mid)" : "var(--line)" }}
              >
                <span
                  className="absolute top-0.5 w-3 h-3 rounded-full bg-ink transition-all"
                  style={{ left: showLifestyle ? 18 : 2 }}
                />
              </span>
              {showLifestyle ? "Showing" : "Hiding"} {lifestyleN} lifestyle-managed
            </button>
          )}
        </div>
      </header>

      <main className="flex-1">
        {view === "drugs" ? (
          <DrugEncyclopedia onOpen={setDrugInn} />
        ) : empty ? (
          <EmptyState />
        ) : view === "grid" ? (
          <MasterGrid dashboard={dash} onSelect={setSelected} onOpenDrug={setDrugInn} />
        ) : view === "landscape" ? (
          <GapLandscape dashboard={dash} onSelect={setSelected} />
        ) : (
          <FormularySimulator dashboard={dash} />
        )}
      </main>

      <footer className="border-t border-line px-4 py-3 text-xs text-muted">
        <div className="mb-1">
          <span className="text-text">Excluded by design</span> (frontier is lifestyle, not a
          molecule): {dashboard.excluded.map((e) => e.name).join(" · ") || "—"}
        </div>
        <div className="num">
          generated {dashboard.generated.slice(0, 10)} · FDA facts {dashboard.drug_facts_retrieved} ·
          sources: FDA Orange/Purple Book, openFDA, PubMed/PMC, ClinicalTrials.gov
        </div>
      </footer>

      {selected && (
        <DeepDive
          tcr={selected}
          node={byId.get(selected.disease_id)}
          onClose={() => setSelected(null)}
          onOpenDrug={setDrugInn}
        />
      )}

      <DrugDetail inn={drugInn} onClose={() => setDrugInn(null)} />
    </div>
  );
}

function EmptyState() {
  return (
    <div className="p-10 text-center text-muted">
      No verified records yet. Run <code className="num text-text">npm run finalize</code> to
      populate the dashboard from verified data.
    </div>
  );
}
