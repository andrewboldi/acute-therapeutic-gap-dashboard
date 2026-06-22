import { useMemo, useState } from "react";
import type { Dashboard, GapClass, TCR } from "@acute/shared";
import { GapSpectrumBar } from "../components/GapSpectrumBar";
import { ConfidenceChip } from "../components/ConfidenceChip";
import { StateBadge } from "../components/StateBadge";
import { formatR } from "../lib/gapColor";
import {
  type GridRow,
  buildRows,
  displayGapClass,
  displayR,
  gapSeverity,
  groupBySystem,
  rValue,
  unbuiltRows,
} from "../lib/selectors";

const GAP_CLASSES: GapClass[] = ["TRANSFORMATIVE", "SUBSTANTIAL", "MODERATE", "NEGLIGIBLE"];

function leadDrugs(tcr: TCR, which: "frontier_soc" | "generic_best"): string {
  const reg = tcr[which];
  if (!reg) return "—";
  const names = reg.drugs.map((d) => d.inn);
  return names.slice(0, 2).join(" + ") + (names.length > 2 ? " +…" : "");
}

export function MasterGrid({
  dashboard,
  onSelect,
}: {
  dashboard: Dashboard;
  onSelect: (tcr: TCR) => void;
}) {
  const [q, setQ] = useState("");
  const [gapFilter, setGapFilter] = useState<GapClass | "all">("all");
  const [sortBy, setSortBy] = useState<"gap" | "retention" | "confidence">("gap");

  const rows = useMemo(() => buildRows(dashboard), [dashboard]);
  const unbuilt = useMemo(() => unbuiltRows(dashboard), [dashboard]);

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
    if (gapFilter !== "all") r = r.filter((x) => x.tcr.gap?.gap_class === gapFilter);
    return r;
  }, [rows, q, gapFilter]);

  const sorter = (a: GridRow, b: GridRow) => {
    if (sortBy === "gap") return gapSeverity(a.tcr) - gapSeverity(b.tcr);
    if (sortBy === "retention") return (rValue(a.tcr) ?? 1) - (rValue(b.tcr) ?? 1);
    return (a.tcr.confidence ?? 0) - (b.tcr.confidence ?? 0);
  };

  const grouped = useMemo(() => {
    const g = groupBySystem([...filtered].sort(sorter));
    return g;
  }, [filtered, sortBy]);

  return (
    <div className="px-4 py-3">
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
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          aria-label="Sort by"
          className="bg-panel border border-line rounded px-2 py-1 text-sm"
        >
          <option value="gap">Sort: gap severity</option>
          <option value="retention">Sort: retention R</option>
          <option value="confidence">Sort: confidence</option>
        </select>
        <span className="num text-xs text-muted ml-auto">
          {filtered.length} strata{unbuilt.length ? ` · ${unbuilt.length} unbuilt` : ""}
        </span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full text-sm border-collapse min-w-[860px]">
          <thead>
            <tr className="text-muted text-xs text-left border-b border-line">
              <th className="font-medium px-3 py-2">Disease · stratum</th>
              <th className="font-medium px-3 py-2">Frontier SoC</th>
              <th className="font-medium px-3 py-2">Generic-best</th>
              <th className="font-medium px-3 py-2 w-[200px]">Gap spectrum</th>
              <th className="font-medium px-3 py-2">R</th>
              <th className="font-medium px-3 py-2">Conf</th>
              <th className="font-medium px-3 py-2">State</th>
            </tr>
          </thead>
          <tbody>
            {grouped.map(([system, sysRows]) => (
              <SystemGroup key={system} system={system} rows={sysRows} onSelect={onSelect} />
            ))}
            {grouped.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-muted">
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
  );
}

function SystemGroup({
  system,
  rows,
  onSelect,
}: {
  system: string;
  rows: GridRow[];
  onSelect: (tcr: TCR) => void;
}) {
  return (
    <>
      <tr className="bg-panel2/60">
        <td colSpan={7} className="px-3 py-1.5 text-xs uppercase tracking-wide text-muted font-medium">
          {system}
          <span className="num ml-2 text-muted/70">{rows.length}</span>
        </td>
      </tr>
      {rows.map((r) => (
        <tr
          key={r.key}
          tabIndex={0}
          onClick={() => onSelect(r.tcr)}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(r.tcr))}
          className="border-b border-line/60 hover:bg-panel cursor-pointer focus:bg-panel"
        >
          <td className="px-3 py-2">
            <div className="text-text">{r.diseaseName}</div>
            <div className="num text-muted" style={{ fontSize: 10 }}>
              {r.stratumLabel}
            </div>
          </td>
          <td className="px-3 py-2 text-muted">{leadDrugs(r.tcr, "frontier_soc")}</td>
          <td className="px-3 py-2 text-muted">{leadDrugs(r.tcr, "generic_best")}</td>
          <td className="px-3 py-2">
            <div className="flex items-center gap-2">
              <GapSpectrumBar R={displayR(r.tcr)} />
              <span className="num text-xs text-muted">
                {displayGapClass(r.tcr)?.slice(0, 4) ?? "—"}
              </span>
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
      ))}
    </>
  );
}
