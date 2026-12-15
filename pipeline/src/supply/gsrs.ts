// FDA Global Substance Registration System (GSRS) → what an ingredient IS.
//
// Every ingredient on an FDA label carries a UNII code; GSRS is FDA's registry
// behind those codes. For a defined chemical it gives formula, molecular weight
// and structure; for a polymer, protein, mixture or natural material it gives
// its class and, where FDA recorded it, what it comes from (e.g. heparin sodium
// → parent material "SUS SCROFA INTESTINAL MUCOSA"; a plant extract → genus,
// species and plant part). We keep only those identity fields.

export const GSRS_BASE = "https://gsrs.ncats.nih.gov/ginas/app/api/v1/substances";

export function gsrsUrl(unii: string): string {
  return `${GSRS_BASE}(${encodeURIComponent(unii)})`;
}

export function gsrsPageUrl(unii: string): string {
  return `https://gsrs.ncats.nih.gov/ginas/app/beta/substances/${encodeURIComponent(unii)}`;
}

export interface SubstanceIdentity {
  unii: string;
  name: string;
  /** chemical | protein | polymer | mixture | structurallyDiverse | nucleicAcid | specifiedSubstanceG1 | concept … */
  class: string;
  formula: string | null;
  mw: number | null;
  smiles: string | null;
  /** polymer source type as FDA classifies it, e.g. BIOSYNTHETIC, SYNTHETIC */
  sourceType: string | null;
  /** parent/source material named by FDA, e.g. "SUS SCROFA INTESTINAL MUCOSA" */
  parent: { name: string; unii: string | null } | null;
  /** for natural materials: organism and part, e.g. "Zea mays" + ["seed"] */
  organism: string | null;
  parts: string[];
  /** for mixtures: the named components */
  components: string[];
}

type J = Record<string, unknown>;
const s = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

function ref(v: unknown): { name: string; unii: string | null } | null {
  if (!v || typeof v !== "object") return null;
  const r = v as J;
  const name = s(r["refPname"]) ?? s(r["name"]);
  return name ? { name, unii: s(r["approvalID"]) ?? s(r["linkingID"]) } : null;
}

export function parseGsrs(json: unknown, unii: string): SubstanceIdentity | null {
  if (!json || typeof json !== "object") return null;
  const j = json as J;
  const cls = s(j["substanceClass"]);
  if (!cls) return null;
  const out: SubstanceIdentity = {
    unii,
    name: s(j["_name"]) ?? unii,
    class: cls,
    formula: null,
    mw: null,
    smiles: null,
    sourceType: null,
    parent: null,
    organism: null,
    parts: [],
    components: [],
  };
  const st = j["structure"] as J | undefined;
  if (st) {
    out.formula = s(st["formula"]);
    out.mw = typeof st["mwt"] === "number" ? Math.round((st["mwt"] as number) * 100) / 100 : null;
    out.smiles = s(st["smiles"]);
  }
  const poly = j["polymer"] as J | undefined;
  const pc = poly?.["classification"] as J | undefined;
  if (pc) {
    out.sourceType = s(pc["sourceType"]);
    out.parent = ref(pc["parentSubstance"]);
  }
  const sd = j["structurallyDiverse"] as J | undefined;
  if (sd) {
    const genus = s(sd["organismGenus"]);
    const species = s(sd["organismSpecies"]);
    out.organism = genus ? [genus, species].filter(Boolean).join(" ") : null;
    out.parts = Array.isArray(sd["part"]) ? (sd["part"] as unknown[]).map(s).filter((x): x is string => !!x) : [];
    out.sourceType = s(sd["sourceMaterialClass"]) ?? out.sourceType;
    out.parent = ref(sd["parentSubstance"]) ?? out.parent;
  }
  const mix = j["mixture"] as J | undefined;
  if (mix) {
    out.components = ((mix["components"] as J[] | undefined) ?? [])
      .map((c) => ref(c["substance"])?.name)
      .filter((x): x is string => !!x);
    out.parent = ref(mix["parentSubstance"]) ?? out.parent;
  }
  return out;
}
