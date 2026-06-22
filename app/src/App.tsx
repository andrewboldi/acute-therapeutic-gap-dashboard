import { useState } from "react";
import clsx from "clsx";
import type { TCR } from "@acute/shared";
import { CoverageBanner } from "./components/CoverageBanner";
import { dashboard } from "./lib/data";
import { nodesById } from "./lib/selectors";
import { DeepDive } from "./views/DeepDive";
import { FormularySimulator } from "./views/FormularySimulator";
import { GapLandscape } from "./views/GapLandscape";
import { MasterGrid } from "./views/MasterGrid";

type View = "grid" | "landscape" | "simulator";

const TABS: { id: View; label: string }[] = [
  { id: "grid", label: "Master Grid" },
  { id: "landscape", label: "Gap Landscape" },
  { id: "simulator", label: "Formulary Simulator" },
];

export function App() {
  const [view, setView] = useState<View>("grid");
  const [selected, setSelected] = useState<TCR | null>(null);
  const byId = nodesById(dashboard);
  const empty = dashboard.tcrs.length === 0;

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
        <div className="mt-2">
          <CoverageBanner coverage={dashboard.coverage} />
        </div>
      </header>

      <main className="flex-1">
        {empty ? (
          <EmptyState />
        ) : view === "grid" ? (
          <MasterGrid dashboard={dashboard} onSelect={setSelected} />
        ) : view === "landscape" ? (
          <GapLandscape dashboard={dashboard} onSelect={setSelected} />
        ) : (
          <FormularySimulator dashboard={dashboard} />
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
        <DeepDive tcr={selected} node={byId.get(selected.disease_id)} onClose={() => setSelected(null)} />
      )}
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
