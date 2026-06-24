import { type ReactNode, useMemo, useState } from "react";
import { type CSystemResult, type Dashboard, recomputeCSystem } from "@acute/shared";
import { Gloss } from "../components/Gloss";
import { ViewIntro } from "../components/ViewIntro";
import { type FormularyStats, formularyStats, nodesById, weightsMap } from "../lib/selectors";

function Toggle({
  on,
  set,
  label,
  hint,
}: {
  on: boolean;
  set: (v: boolean) => void;
  label: ReactNode;
  hint: ReactNode;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => set(!on)}
      className="flex items-start gap-3 text-left rounded-lg border border-line bg-panel p-3 hover:bg-panel2 w-full"
    >
      <span
        className="mt-0.5 w-9 h-5 rounded-full flex-shrink-0 relative transition-colors"
        style={{ background: on ? "var(--gap-low)" : "var(--line)" }}
      >
        <span
          className="absolute top-0.5 w-4 h-4 rounded-full bg-ink transition-all"
          style={{ left: on ? 18 : 2 }}
        />
      </span>
      <span>
        <span className="text-sm text-text block">{label}</span>
        <span className="text-xs text-muted block">{hint}</span>
      </span>
    </button>
  );
}

export function FormularySimulator({ dashboard }: { dashboard: Dashboard }) {
  const byId = useMemo(() => nodesById(dashboard), [dashboard]);
  const weights = useMemo(() => weightsMap(dashboard), [dashboard]);
  const [biosim, setBiosim] = useState(false);
  const [exclShort, setExclShort] = useState(false);

  const baseline = useMemo(
    () => recomputeCSystem(dashboard.tcrs, byId, weights, { treatBiosimilarsAsGeneric: false, excludeShortaged: false }),
    [dashboard, byId, weights],
  );
  const current = useMemo(
    () => recomputeCSystem(dashboard.tcrs, byId, weights, { treatBiosimilarsAsGeneric: biosim, excludeShortaged: exclShort }),
    [dashboard, byId, weights, biosim, exclShort],
  );

  const deltaPts = (current.value - baseline.value) * 100;
  const baseMap = new Map(baseline.perSystem.map((s) => [s.system, s.contribution]));
  const maxContrib = Math.max(0.0001, ...current.perSystem.map((s) => s.contribution));

  const stats = useMemo(() => formularyStats(dashboard), [dashboard]);

  return (
    <div className="px-4 py-3 max-w-3xl">
      <ViewIntro
        title="Formulary Simulator — one number for the whole system"
        lead={
          <>
            <Gloss term="C_system">
              C<sub>system</sub> = Σ w<sub>i</sub> · R<sub>i</sub>⋆
            </Gloss>{" "}
            rolls every condition into a single score: the burden-weighted fraction of
            standard-of-care that survives if you can only stock generics. Toggle the policy levers
            below to watch the system-wide number — and each organ system's contribution — move.
          </>
        }
        legend={[
          {
            term: <Gloss term="C_system">C_system</Gloss>,
            def: "burden-weighted % of SoC kept on generics alone",
          },
          {
            term: "Allow biosimilars",
            def: (
              <>
                count <Gloss term="351(k)">351(k)</Gloss> biosimilars as generic-equivalent
              </>
            ),
          },
          {
            term: "Exclude shortaged",
            def: (
              <>
                drop generics in live FDA <Gloss term="shortage">shortage</Gloss>
              </>
            ),
          },
        ]}
      />

      <ResultsSummary stats={stats} cSystemPct={baseline.value * 100} />

      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <Toggle
          on={biosim}
          set={setBiosim}
          label={
            <>
              Allow <Gloss term="biosimilar">biosimilars</Gloss>
            </>
          }
          hint={
            <>
              Treat <Gloss term="351(k)">351(k)</Gloss> biosimilars as generic-equivalent
            </>
          }
        />
        <Toggle
          on={exclShort}
          set={setExclShort}
          label="Exclude shortaged"
          hint={
            <>
              Drop generics currently in FDA <Gloss term="shortage">shortage</Gloss>
            </>
          }
        />
      </div>

      <div className="rounded-lg border border-line bg-panel p-5 mb-5 flex items-end gap-6">
        <div>
          <div className="text-xs text-muted uppercase tracking-wide">
            <Gloss term="C_system">C_system</Gloss>
          </div>
          <div className="num text-5xl font-semibold" style={{ color: "var(--gap-low)" }}>
            {(current.value * 100).toFixed(1)}
            <span className="text-2xl text-muted">%</span>
          </div>
        </div>
        <div className="pb-1">
          <div className="text-xs text-muted">vs strict baseline {(baseline.value * 100).toFixed(1)}%</div>
          <div
            className="num text-lg"
            style={{ color: deltaPts > 0.05 ? "var(--gap-low)" : deltaPts < -0.05 ? "var(--gap-high)" : "var(--muted)" }}
          >
            {deltaPts >= 0 ? "+" : ""}
            {deltaPts.toFixed(1)} pts
          </div>
        </div>
      </div>

      <h3 className="text-xs uppercase tracking-wide text-muted mb-2">Contribution by organ system</h3>
      <SystemBars current={current} baseMap={baseMap} max={maxContrib} />

      <p className="text-xs text-muted mt-5 leading-relaxed border-t border-line pt-3">
        In acute care, <Gloss term="shortage"><span className="text-text">drug shortages</span></Gloss>{" "}
        dominate: excluding generics in live FDA shortage (heparin, dexamethasone, epinephrine…)
        sharply lowers C<sub>system</sub>. The{" "}
        <Gloss term="biosimilar"><span className="text-text">biosimilar</span></Gloss> toggle is
        near-flat here by design — the
        frontier biologics in this seed (rasburicase, andexanet, tenecteplase) have no marketed
        biosimilar, so none is recoverable; biosimilars chiefly close <em>chronic</em> oncology /
        immunology gaps, which are out of scope.
      </p>
    </div>
  );
}

/** "A, B and C" from a list (caps at `max`). */
function andList(items: string[], max = 3): string {
  const xs = items.slice(0, max);
  if (xs.length <= 1) return xs.join("");
  return `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

const TIER_LABEL: Record<string, string> = {
  curative: "curative",
  disease_modifying: "disease-modifying",
  symptomatic: "symptomatic",
  marginal: "marginal",
  supportive_only: "supportive-only",
};

/**
 * Plain-language results paragraph. Every number is computed from live dashboard
 * data (see formularyStats) so the prose can't drift out of sync with the grid.
 */
function ResultsSummary({ stats, cSystemPct }: { stats: FormularyStats; cSystemPct: number }) {
  const sysNames = andList(stats.systems.map((s) => s.system));
  const exampleNames = andList(
    stats.worst.filter((w) => w.gapClass === "TRANSFORMATIVE").map((w) => w.name),
    3,
  );
  // Largest absolute-efficacy tier on the frontier (optional flavor).
  const topTier = stats.absMix.slice().sort((a, b) => b.count - a.count)[0];
  const absTotal = stats.absMix.reduce((s, x) => s + x.count, 0);

  return (
    <div className="rounded-lg border border-line bg-panel/40 px-4 py-3 mb-5 text-sm text-text leading-relaxed">
      <span className="text-xs uppercase tracking-wide text-muted block mb-1.5">Results, in plain language</span>
      <p>
        Across <span className="num">{stats.conditions}</span> acute conditions (
        <span className="num">{stats.strata}</span> strata, the line-of-therapy /
        biomarker / population sub-rows behind them), generic-only regimens retain{" "}
        <span className="num font-semibold" style={{ color: "var(--gap-low)" }}>
          {cSystemPct.toFixed(0)}%
        </span>{" "}
        of the <Gloss term="frontier">frontier</Gloss> <Gloss term="SoC">standard of care</Gloss>{" "}
        system-wide (<Gloss term="C_system">C_system</Gloss>).{" "}
        <span className="num">{stats.pctNegligible.toFixed(0)}%</span> of conditions sit in the{" "}
        <Gloss term="NEGLIGIBLE">NEGLIGIBLE</Gloss> band — generics essentially match the frontier — while{" "}
        only <span className="num">{stats.nTransformative}</span> are{" "}
        <Gloss term="TRANSFORMATIVE">TRANSFORMATIVE</Gloss> (generics keep under 40%)
        {stats.systems.length > 0 && (
          <>
            , concentrated in {sysNames}
            {exampleNames && <> (e.g. {exampleNames})</>}
          </>
        )}
        .{" "}
        {stats.noGenericStrata > 0 && (
          <>
            <span className="num">{stats.noGenericStrata}</span>{" "}
            {stats.noGenericStrata === 1 ? "stratum has" : "strata have"} no assemblable generic at all
            {stats.shortageGenerics > 0 && (
              <>
                , and <span className="num">{stats.shortageGenerics}</span> distinct generics are in live FDA{" "}
                <Gloss term="shortage">shortage</Gloss>
              </>
            )}
            .
          </>
        )}
        {topTier && absTotal > 0 && (
          <>
            {" "}
            On <Gloss term="absolute efficacy">absolute efficacy</Gloss>, the largest share of frontier arms is{" "}
            {TIER_LABEL[topTier.tier] ?? topTier.tier} (<span className="num">{topTier.count}</span> of{" "}
            <span className="num">{absTotal}</span> strata).
          </>
        )}
      </p>
    </div>
  );
}

function SystemBars({
  current,
  baseMap,
  max,
}: {
  current: CSystemResult;
  baseMap: Map<string, number>;
  max: number;
}) {
  if (current.perSystem.length === 0) {
    return <div className="text-xs text-muted">No verified strata with burden weight yet.</div>;
  }
  return (
    <div className="space-y-1.5">
      {current.perSystem.map((s) => {
        const base = baseMap.get(s.system) ?? 0;
        const moved = s.contribution - base;
        return (
          <div key={s.system} className="flex items-center gap-2 text-xs">
            <span className="w-40 truncate text-muted text-right">{s.system}</span>
            <div className="flex-1 h-4 bg-panel rounded relative overflow-hidden border border-line">
              <div
                className="h-full"
                style={{ width: `${(s.contribution / max) * 100}%`, background: "var(--gap-low)", opacity: 0.7 }}
              />
            </div>
            <span className="num w-14 text-right">{(s.contribution * 100).toFixed(1)}%</span>
            <span
              className="num w-12 text-right"
              style={{ color: moved > 0.0005 ? "var(--gap-low)" : moved < -0.0005 ? "var(--gap-high)" : "var(--muted)" }}
            >
              {Math.abs(moved) < 0.0005 ? "" : `${moved > 0 ? "+" : ""}${(moved * 100).toFixed(1)}`}
            </span>
          </div>
        );
      })}
    </div>
  );
}
