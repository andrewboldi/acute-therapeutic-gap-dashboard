import { useMemo, useState } from "react";
import { Gloss } from "../components/Gloss";
import { ViewIntro } from "../components/ViewIntro";
import {
  type DrugIndexEntry,
  drugMeta,
  drugs as allDrugs,
  hasExcipients,
  hasStructure,
} from "../lib/drugs";

const MODALITY_LABEL: Record<string, string> = {
  small_molecule: "small molecule",
  biologic: "biologic",
  cell_gene: "cell / gene",
  device_combo: "device combo",
};

function modalityLabel(modality: DrugIndexEntry["modality"]): string {
  return modality ? (MODALITY_LABEL[modality] ?? modality) : "—";
}

type SortKey = "inn" | "modality" | "kind" | "brands" | "excipients" | "refs";

const COLS: { key: SortKey; label: string; className?: string }[] = [
  { key: "inn", label: "INN (generic name)" },
  { key: "modality", label: "Modality" },
  { key: "kind", label: "Structure" },
  { key: "brands", label: "# brands" },
  { key: "excipients", label: "Excipients" },
  { key: "refs", label: "Referenced" },
];

function value(d: DrugIndexEntry, key: SortKey): string | number {
  switch (key) {
    case "inn":
      return d.inn.toLowerCase();
    case "modality":
      return modalityLabel(d.modality).toLowerCase();
    case "kind":
      return hasStructure(d) ? 0 : 1; // small-molecule first
    case "brands":
      return d.brands.length;
    case "excipients":
      return hasExcipients(d) ? 0 : 1; // sourced first
    case "refs":
      return d.ref_count;
  }
}

export function DrugEncyclopedia({ onOpen }: { onOpen: (inn: string) => void }) {
  const [q, setQ] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("refs");
  const [sortDir, setSortDir] = useState<1 | -1>(-1); // most-referenced first by default

  const filtered = useMemo(() => {
    if (!q.trim()) return allDrugs;
    const needle = q.toLowerCase();
    return allDrugs.filter(
      (d) =>
        d.inn.toLowerCase().includes(needle) ||
        d.brands.some((b) => b.brand_name.toLowerCase().includes(needle)) ||
        d.brands.some((b) => (b.manufacturer ?? "").toLowerCase().includes(needle)),
    );
  }, [q]);

  const sorted = useMemo(() => {
    const cmp = (a: DrugIndexEntry, b: DrugIndexEntry) => {
      const av = value(a, sortKey);
      const bv = value(b, sortKey);
      const base =
        typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av).localeCompare(String(bv));
      // tie-break by ref_count desc so order is stable and meaningful
      return (base || b.ref_count - a.ref_count) * sortDir;
    };
    return [...filtered].sort(cmp);
  }, [filtered, sortKey, sortDir]);

  const onSort = (key: SortKey) => {
    if (key === sortKey) setSortDir((d) => (d === 1 ? -1 : 1));
    else {
      setSortKey(key);
      setSortDir(key === "inn" ? 1 : -1);
    }
  };

  return (
    <div className="px-4 py-3">
      <ViewIntro
        title="Drug Encyclopedia — every referenced molecule, sourced"
        lead={
          <>
            One row per drug referenced across the therapeutic records. Each entry is{" "}
            provenance-stamped from public authorities — chemical structure from PubChem, brand
            names and inactive ingredients from openFDA. Nothing is invented: a missing field means
            the source returned no data. Click any row for structure, brands, and formulation.
          </>
        }
        legend={[
          { term: "Modality", def: "small-molecule vs biologic — only small molecules have true generics" },
          { term: "Structure", def: "2D chemical structure on file (PubChem) — biologics have none" },
          { term: "# brands", def: "distinct marketed brand names (openFDA NDC)" },
          { term: "Excipients", def: "inactive-ingredient list published in the FDA label" },
          { term: "Referenced", def: "how many therapeutic records cite this drug" },
        ]}
      />
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Filter by INN, brand, or manufacturer…"
          aria-label="Filter drugs"
          className="bg-panel border border-line rounded px-2 py-1 text-sm w-64 placeholder:text-muted"
        />
        <span className="text-xs text-muted">click a column header to sort</span>
        <span className="num text-xs text-muted ml-auto">
          {filtered.length} of {allDrugs.length} sourced · {drugMeta.distinct_inns_total} referenced
          in total
        </span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full text-sm border-collapse min-w-[720px]">
          <thead>
            <tr className="text-muted text-xs text-left border-b border-line">
              {COLS.map((c) => (
                <th key={c.key} className={`font-medium ${c.className ?? ""}`}>
                  <button
                    type="button"
                    onClick={() => onSort(c.key)}
                    aria-label={`Sort by ${c.label}`}
                    aria-sort={
                      sortKey === c.key ? (sortDir === 1 ? "ascending" : "descending") : "none"
                    }
                    className="w-full text-left px-3 py-2 flex items-center gap-1 hover:text-text"
                  >
                    {c.label}
                    <span
                      className="num"
                      aria-hidden
                      style={{ opacity: sortKey === c.key ? 1 : 0.25 }}
                    >
                      {sortKey === c.key ? (sortDir === 1 ? "▲" : "▼") : "▲"}
                    </span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((d) => (
              <DrugRow key={d.inn} d={d} onOpen={onOpen} />
            ))}
            {sorted.length === 0 && (
              <tr>
                <td colSpan={COLS.length} className="px-3 py-6 text-center text-muted">
                  No drugs match — try clearing the filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DrugRow({ d, onOpen }: { d: DrugIndexEntry; onOpen: (inn: string) => void }) {
  const smallMol = hasStructure(d);
  const exc = hasExcipients(d);
  return (
    <tr
      tabIndex={0}
      onClick={() => onOpen(d.inn)}
      onKeyDown={(e) =>
        (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onOpen(d.inn))
      }
      className="border-b border-line/60 hover:bg-panel cursor-pointer focus:bg-panel"
    >
      <td className="px-3 py-2">
        <span className="text-text capitalize">{d.inn}</span>
      </td>
      <td className="px-3 py-2 text-muted">
        {d.modality ? (
          <Gloss term={d.modality}>{modalityLabel(d.modality)}</Gloss>
        ) : (
          <span>—</span>
        )}
      </td>
      <td className="px-3 py-2">
        {smallMol ? (
          <span className="text-muted">2D structure</span>
        ) : (
          <span className="text-muted/70">none — biologic</span>
        )}
      </td>
      <td className="px-3 py-2 num text-text">{d.brands.length || "—"}</td>
      <td className="px-3 py-2">
        {exc ? (
          <span className="text-muted">sourced</span>
        ) : (
          <span className="text-muted/70">not in label</span>
        )}
      </td>
      <td className="px-3 py-2 num text-muted whitespace-nowrap">
        in {d.ref_count} record{d.ref_count === 1 ? "" : "s"}
      </td>
    </tr>
  );
}
