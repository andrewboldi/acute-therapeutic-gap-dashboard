import type { Substance } from "@acute/shared";
import { ingredientName, materialName } from "../lib/names";
import { to } from "../lib/router";
import { ingredientEntries, structureUrl, supply } from "../lib/supply";
import { StructureImage } from "./ui";

const CLASS_WORDS: Record<string, string> = {
  chemical: "Defined chemical",
  protein: "Protein",
  polymer: "Polymer",
  mixture: "Mixture",
  structurallyDiverse: "Natural material",
  nucleicAcid: "Nucleic acid",
  specifiedSubstanceG1: "Specified substance",
  concept: "Concept, no single structure",
};

export function gsrsPage(unii: string): string {
  return `https://gsrs.ncats.nih.gov/ginas/app/beta/substances/${encodeURIComponent(unii)}`;
}

function linkIfKnown(name: string, unii: string | null) {
  if (unii && (ingredientEntries().has(unii) || supply.substances[unii])) {
    return <a href={to.ingredient(unii)}>{materialName(name)}</a>;
  }
  return materialName(name);
}

/** What FDA's substance registry says an ingredient is. Only fields it filled are shown. */
export function SubstanceFacts({ unii, showStructure = true }: { unii: string; showStructure?: boolean }) {
  const s: Substance | undefined = supply.substances[unii];
  const img = showStructure ? structureUrl(unii) : null;
  if (!s) {
    return (
      <p className="text-sm text-fg3">
        UNII <a href={gsrsPage(unii)} target="_blank" rel="noreferrer">{unii}</a>. The substance registry record was not read.
      </p>
    );
  }
  const rows: [string, React.ReactNode][] = [];
  rows.push(["Kind", CLASS_WORDS[s.class] ?? s.class]);
  if (s.sourceType) rows.push(["Source", s.sourceType.toLowerCase()]);
  if (s.parent) rows.push(["Made from", linkIfKnown(s.parent.name, s.parent.unii)]);
  if (s.organism) rows.push(["Organism", [materialName(s.organism), ...s.parts.map((p) => p.toLowerCase())].join(", ")]);
  if (s.components.length) rows.push(["Components", s.components.map((c) => ingredientName(c)).join("; ")]);
  if (s.formula) rows.push(["Formula", <span className="num">{s.formula.replace(/\./g, " · ")}</span>]);
  if (s.mw != null) rows.push(["Molecular weight", <span className="num">{s.mw.toLocaleString("en-US")} g/mol</span>]);
  rows.push([
    "UNII",
    <a href={gsrsPage(unii)} target="_blank" rel="noreferrer" className="num">
      {unii}
    </a>,
  ]);

  return (
    <div className="flex flex-wrap items-start gap-5">
      {img && <StructureImage src={img} alt={`Structure of ${ingredientName(s.name)}`} size={196} />}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-fg3">{k}</dt>
            <dd className="min-w-0 break-words">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
