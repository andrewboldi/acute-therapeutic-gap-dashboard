import { useMemo, useState } from "react";
import type { Dashboard, GapClass, TCR } from "@acute/shared";
import { TIER_META } from "../components/AbsoluteEfficacyBadge";
import { ConfidenceChip } from "../components/ConfidenceChip";
import { DeepDiveContent } from "../components/DeepDiveContent";
import { DrugLink } from "../components/DrugLink";
import { GapSpectrumBar } from "../components/GapSpectrumBar";
import { Gloss } from "../components/Gloss";
import { LifestyleBadge } from "../components/LifestyleBadge";
import { StateBadge } from "../components/StateBadge";
import { ViewIntro } from "../components/ViewIntro";
import { effShort } from "../lib/effFormat";
import { formatR, gapColor } from "../lib/gapColor";
import {
  type GridRow,
  buildRows,
  displayGapClass,
  displayR,
  gapSeverity,
  nodesById,
  unbuiltRows,
} from "../lib/selectors";

const GAP_CLASSES: GapClass[] = ["TRANSFORMATIVE", "SUBSTANTIAL", "MODERATE", "NEGLIGIBLE"];

type SortKey = "disease" | "frontier" | "generic" | "gap" | "R" | "conf" | "state";
const STATE_ORDER: Record<TCR["state"], number> = { review: 0, unverifiable: 1, provisional: 2, verified: 3 };

function leadDrugs(tcr: TCR, which: "frontier_soc" | "generic_best"): string {
  const reg = tcr[which];
  if (!reg) return "—";
  const names = reg.drugs.map((d) => d.inn);
  return names.slice(0, 2).join(" + ") + (names.length > 2 ? " +…" : "");
}

/** Same lead-drug display as leadDrugs(), but each name is a clickable DrugLink. */
function leadDrugLinks(
  tcr: TCR,
  which: "frontier_soc" | "generic_best",
  onOpenDrug: (inn: string) => void,
) {
  const reg = tcr[which];
  if (!reg) return "—";
  const names = reg.drugs.map((d) => d.inn);
  const shown = names.slice(0, 2);
  return (
    <>
      {shown.map((inn, i) => (
        <span key={inn}>
          {i > 0 && " + "}
          <DrugLink inn={inn} onOpenDrug={onOpenDrug} />
        </span>
      ))}
      {names.length > 2 && " +…"}
    </>
  );
}

/** Compact absolute-quality marker for the grid: a colored dot whose tooltip names the tier. */
function TierDot({ tcr }: { tcr: TCR }) {
  const ae = tcr.frontier_soc.absolute_efficacy;
  if (!ae) return null;
  const m = TIER_META[ae.tier];
  if (!m) return null;
  return (
    <span
      title={`Frontier is ${m.label.toLowerCase()} — ${m.def}${ae.note ? " " + ae.note : ""}`}
      aria-label={`Frontier absolute quality: ${m.label}`}
      className="inline-block w-2 h-2 rounded-full flex-shrink-0 cursor-help align-middle"
      style={{ background: m.color }}
    />
  );
}

function value(row: GridRow, key: SortKey): string | number {
  switch (key) {
    case "disease":
      return row.diseaseName.toLowerCase();
    case "frontier":
      return leadDrugs(row.tcr, "frontier_soc").toLowerCase();
    case "generic":
      return leadDrugs(row.tcr, "generic_best").toLowerCase();
    case "gap":
      return gapSeverity(row.tcr); // 0 = worst
    case "R": {
      const r = displayR(row.tcr);
      return r == null ? 2 : Array.isArray(r) ? (r[0] + r[1]) / 2 : r;
    }
    case "conf":
      return row.tcr.confidence ?? -1;
    case "state":
      return STATE_ORDER[row.tcr.state];
  }
}

const COLS: { key: SortKey; label: string; className?: string }[] = [
  { key: "disease", label: "Disease · stratum" },
  { key: "frontier", label: "Frontier SoC" },
  { key: "generic", label: "Generic-best" },
  { key: "gap", label: "Gap spectrum", className: "w-[200px]" },
  { key: "R", label: "R" },
  { key: "conf", label: "Conf" },
  { key: "state", label: "State" },
];

export function MasterGrid({
  dashboard,
  onOpenDrug,
}: {
  dashboard: Dashboard;
  onOpenDrug: (inn: string) => void;
}) {
  const [q, setQ] = useState("");
  const [gapFilter, setGapFilter] = useState<GapClass | "all">("all");
  const [sortKey, setSortKey] = useState<SortKey>("gap");
  const [sortDir, setSortDir] = useState<1 | -1>(1); // 1 asc (worst-gap first by default)

  const rows = useMemo(() => buildRows(dashboard), [dashboard]);
  const unbuilt = useMemo(() => unbuiltRows(dashboard), [dashboard]);
  const byId = useMemo(() => nodesById(dashboard), [dashboard]);

  // Local selection drives the persistent right pane (default: worst-gap row).
  const defaultSelected = useMemo(
    () => [...rows].sort((a, b) => gapSeverity(a.tcr) - gapSeverity(b.tcr))[0]?.tcr ?? null,
    [rows],
  );
  const [selected, setSelected] = useState<TCR | null>(defaultSelected);

  const filtered = useMemo(() => {
    let r = rows;
    if (q.trim()) {
      const needle = q.toLowerCase();
      r = r.filter(
        (x) =>
          x.diseaseName.toLowerCase().includes(needle) ||
          x.system.toLowerCase().includes(needle) ||
          leadDrugs(x.tcr, "frontier_soc").toLowerCase().includes(needle) ||
          leadDrugs(x.tcr, "generic_best").toLowerCase().includes(needle),
      );
    }
    if (gapFilter !== "all") r = r.filter((x) => displayGapClass(x.tcr) === gapFilter);
    return r;
  }, [rows, q, gapFilter]);

  const sorted = useMemo(() => {
    const cmp = (a: GridRow, b: GridRow) => {
      const av = value(a, sortKey);
      const bv = value(b, sortKey);
      const base = typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv));
      return base * sortDir;
    };
    return [...filtered].sort(cmp);
  }, [filtered, sortKey, sortDir]);

  const onSort = (key: SortKey) => {
    if (key === sortKey) setSortDir((d) => (d === 1 ? -1 : 1));
    else {
      setSortKey(key);
      setSortDir(1);
    }
  };

  return (
    <div className="flex flex-col md:flex-row md:h-[calc(100vh-150px)] gap-0 px-4 py-3">
      <div className="w-full md:w-2/3 md:overflow-y-auto md:pr-3">
      <ViewIntro
        title="Master Grid — every condition, scored"
        lead={
          <>
            One row per disease stratum. Each is scored by how much of the{" "}
            <Gloss term="frontier">frontier</Gloss> standard-of-care a{" "}
            <Gloss term="generic">generic-only</Gloss> regimen retains — the closer{" "}
            <Gloss term="R">R</Gloss> is to 1.0, the more generics alone match the best treatment.
            Click any row for the head-to-head; click a column header to sort.
          </>
        }
        legend={[
          { term: "Frontier SoC", def: "best treatment in guidelines today (generic or not)" },
          { term: "● dot", def: "frontier's absolute quality (curative → supportive); R is only relative" },
          { term: "Generic-best", def: "strongest regimen buildable from generics alone" },
          { term: "Gap spectrum", def: "filled = efficacy kept · hatched = benefit lost" },
          { term: <Gloss term="R">R</Gloss>, def: "efficacy retention = generic ÷ frontier" },
          { term: "Conf", def: "confidence in the record" },
          { term: "State", def: "verification status of the evidence" },
        ]}
      />
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Filter by disease, system, or drug…"
          aria-label="Filter rows"
          className="bg-panel border border-line rounded px-2 py-1 text-sm w-64 placeholder:text-muted"
        />
        <select
          value={gapFilter}
          onChange={(e) => setGapFilter(e.target.value as GapClass | "all")}
          aria-label="Filter by gap class"
          className="bg-panel border border-line rounded px-2 py-1 text-sm"
        >
          <option value="all">All gaps</option>
          {GAP_CLASSES.map((g) => (
            <option key={g} value={g}>
              {g[0] + g.slice(1).toLowerCase()}
            </option>
          ))}
        </select>
        <span className="text-xs text-muted">click a column header to sort</span>
        <span className="num text-xs text-muted ml-auto">
          {filtered.length} strata{unbuilt.length ? ` · ${unbuilt.length} unbuilt` : ""}
        </span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full text-sm border-collapse min-w-[860px]">
          <thead>
            <tr className="text-muted text-xs text-left border-b border-line">
              {COLS.map((c) => (
                <th key={c.key} className={`font-medium ${c.className ?? ""}`}>
                  <button
                    type="button"
                    onClick={() => onSort(c.key)}
                    aria-label={`Sort by ${c.label}`}
                    aria-sort={sortKey === c.key ? (sortDir === 1 ? "ascending" : "descending") : "none"}
                    className="w-full text-left px-3 py-2 flex items-center gap-1 hover:text-text"
                  >
                    {c.label}
                    <span className="num" aria-hidden style={{ opacity: sortKey === c.key ? 1 : 0.25 }}>
                      {sortKey === c.key ? (sortDir === 1 ? "▲" : "▼") : "▲"}
                    </span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <GridRowItem
                key={r.key}
                row={r}
                onSelect={setSelected}
                selected={r.tcr === selected}
                onOpenDrug={onOpenDrug}
              />
            ))}
            {sorted.length === 0 && (
              <tr>
                <td colSpan={COLS.length} className="px-3 py-6 text-center text-muted">
                  No strata match — try clearing filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {unbuilt.length > 0 && (
        <div className="mt-4">
          <h3 className="text-xs uppercase tracking-wide text-muted mb-1">
            In-scope, not yet verified — rendered honestly
          </h3>
          <div className="flex flex-wrap gap-2">
            {unbuilt.map((u) => (
              <span
                key={u.id}
                className="text-xs border border-line rounded px-2 py-1 text-muted flex items-center gap-1.5"
              >
                <StateBadge state="unverifiable" /> {u.name}
              </span>
            ))}
          </div>
        </div>
      )}
      </div>

      <div className="w-full md:w-1/3 mt-4 md:mt-0 md:overflow-y-auto border-t md:border-t-0 md:border-l border-line pt-4 md:pt-0 md:pl-4">
        {selected ? (
          <DeepDiveContent
            tcr={selected}
            node={byId.get(selected.disease_id)}
            onOpenDrug={onOpenDrug}
          />
        ) : (
          <div className="text-sm text-muted">
            Select a condition to see the head-to-head.
          </div>
        )}
      </div>
    </div>
  );
}

function GridRowItem({
  row: r,
  onSelect,
  selected,
  onOpenDrug,
}: {
  row: GridRow;
  onSelect: (tcr: TCR) => void;
  selected: boolean;
  onOpenDrug: (inn: string) => void;
}) {
  const lifestyle = !!r.node?.lifestyle_modifiable;
  return (
    <tr
      tabIndex={0}
      aria-selected={selected}
      onClick={() => onSelect(r.tcr)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(r.tcr))}
      className={`border-b border-line/60 cursor-pointer ${
        selected ? "bg-panel2" : "hover:bg-panel focus:bg-panel"
      }`}
    >
      <td className="px-3 py-2" style={lifestyle ? { boxShadow: "inset 3px 0 0 var(--gap-mid)" } : undefined}>
        <div className="text-text flex items-center gap-1.5 flex-wrap">
          {r.diseaseName}
          {lifestyle && <LifestyleBadge />}
        </div>
        <div className="num text-muted" style={{ fontSize: 10 }}>
          {r.stratumLabel}
          <span className="ml-2 uppercase tracking-wide text-muted/70">{r.system}</span>
        </div>
      </td>
      <td className="px-3 py-2">
        <div className="text-muted flex items-center gap-1.5">
          <TierDot tcr={r.tcr} />
          <span>{leadDrugLinks(r.tcr, "frontier_soc", onOpenDrug)}</span>
        </div>
        <div className="num text-text" style={{ fontSize: 11 }}>
          {effShort(r.tcr.frontier_soc.efficacy)}
        </div>
      </td>
      <td className="px-3 py-2">
        <div className="text-muted">{leadDrugLinks(r.tcr, "generic_best", onOpenDrug)}</div>
        <div className="num" style={{ fontSize: 11, color: gapColor(displayR(r.tcr)) }}>
          {r.tcr.generic_best ? effShort(r.tcr.generic_best.efficacy) : "—"}
        </div>
      </td>
      <td className="px-3 py-2">
        <div className="flex items-center gap-2">
          <GapSpectrumBar R={displayR(r.tcr)} />
          {displayGapClass(r.tcr) ? (
            <span className="num text-xs text-muted">
              <Gloss term={displayGapClass(r.tcr)!}>{displayGapClass(r.tcr)!.slice(0, 4)}</Gloss>
            </span>
          ) : (
            <span className="num text-xs text-muted">—</span>
          )}
        </div>
      </td>
      <td className="px-3 py-2 num">{formatR(displayR(r.tcr))}</td>
      <td className="px-3 py-2">
        <ConfidenceChip c={r.tcr.confidence} />
      </td>
      <td className="px-3 py-2">
        <StateBadge state={r.tcr.state} />
      </td>
    </tr>
  );
}
