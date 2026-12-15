// data/supply-chain.json — each drug's dependency chain, from FDA records.
// Written by pipeline/src/supply/build.ts, read by the app. Every field is
// copied from a named source; an empty list means the source had nothing.

/** A manufacturing/testing/packing site a drug's labels name, keyed by D-U-N-S. */
export interface SiteUse {
  duns: string;
  /** what the site does for this drug, e.g. ["MANUFACTURE", "ANALYSIS"] */
  ops: string[];
  /** how many of the drug's labels name the site */
  labels: number;
}

export type SupplierKind = "active" | "crude" | "further_processing";

/** A company registered with FDA to supply an ingredient in bulk. */
export interface Supplier {
  firm: string;
  /** ISO3, from FDA's establishment registry by exact company name; null when not determinable */
  country: string | null;
  /** names the supplier lists the ingredient under, e.g. ["Crude Heparin"] */
  listed: string[];
  kind: SupplierKind;
}

export interface Counted {
  name: string;
  unii: string | null;
  products: number;
}

export interface ActiveComponent {
  /** the active moiety, e.g. "HEPARIN" (or the treatment's own name when no FDA label was found) */
  moiety: string;
  moietyUnii: string | null;
  /** the exact ingredient forms in products, e.g. HEPARIN SODIUM */
  forms: Counted[];
  suppliers: Supplier[];
}

export interface PatentRef {
  number: string;
  url: string;
}

export interface MadeNote {
  text: string; // verbatim
  source: string; // e.g. "Hazardous Substances Data Bank (HSDB)"
  url: string | null;
  about: string;
  cid: number;
  pubchemUrl: string;
  /** the note only cites where a synthesis was published */
  citationOnly: boolean;
}

export interface LabelStatement {
  text: string; // verbatim sentence from an FDA label's DESCRIPTION
  url: string;
}

export type StartingMaterialRole =
  | "starting material"
  | "reagent"
  | "intermediate"
  | "biological source"
  | "resolving agent"
  | "other";

export interface StartingMaterial {
  name: string;
  role: StartingMaterialRole;
  quote: string; // verbatim text from the source naming the material
  source: string;
  url: string;
}

export interface DrugChain {
  inn: string;
  modality: string | null;
  fda: {
    products: number;
    applications: number;
    companies: number;
    labelsRead: number;
    labelsWithMakers: number;
    queryUrls: string[];
  };
  forms: { form: string; products: number }[];
  sites: SiteUse[];
  components: ActiveComponent[];
  /** suppliers listing a whole combination as one bulk ingredient */
  blendSuppliers: Supplier[];
  /**
   * Set when FDA lists the drug only inside combination products: the other
   * active ingredients in them (e.g. piperacillin → ["TAZOBACTAM"]).
   */
  combinedWith?: string[];
  inactive: Counted[];
  inactiveProducts: number;
  made: {
    notes: MadeNote[];
    patents: PatentRef[];
    label: LabelStatement[];
    startingMaterials: StartingMaterial[];
  };
}

/** What an ingredient is, from FDA's substance registry (GSRS), keyed by UNII. */
export interface Substance {
  unii: string;
  name: string;
  class: string;
  formula: string | null;
  mw: number | null;
  sourceType: string | null;
  parent: { name: string; unii: string | null } | null;
  organism: string | null;
  parts: string[];
  components: string[];
  /** a structure drawing exists at structures/unii/{UNII}.svg */
  structure: boolean;
}

export interface SupplyChainFile {
  meta: {
    generated: string;
    sources: { name: string; url: string; retrieved: string; note: string }[];
    counts: Record<string, number>;
  };
  /** ISO3 → country name as FDA spells it */
  countries: Record<string, string>;
  /** D-U-N-S → registered firm and country */
  sites: Record<string, { name: string; country: string | null }>;
  substances: Record<string, Substance>;
  drugs: Record<string, DrugChain>;
}
