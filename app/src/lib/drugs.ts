import raw from "@data/drugs.json";

/** Provenance stamp on every sourced block: which source, the exact query URL, the date. */
export interface Provenance {
  source: string;
  url: string;
  retrieved: string;
}

export interface ChemStructure {
  pubchem_cid: number | null;
  smiles: string | null;
  inchi: string | null;
  inchikey: string | null;
  matched_name: string | null;
  provenance: Provenance;
}

export interface BrandName {
  brand_name: string;
  manufacturer: string | null;
}

export interface Excipient {
  name: string;
  amount: string | null;
  /** true only when `amount` came verbatim from the source — never display a null amount. */
  quantified: boolean;
}

export interface ExcipientRecord {
  product_ndc: string | null;
  brand_name: string | null;
  manufacturer: string | null;
  /** the inactive_ingredient text exactly as openFDA returned it (audit trail). */
  raw: string;
  excipients: Excipient[];
}

export type Modality = "small_molecule" | "biologic" | "cell_gene" | "device_combo" | null;

export interface DrugIndexEntry {
  inn: string;
  rxnorm_id: string | null;
  unii: string | null;
  modality: Modality;
  ref_count: number;

  structure: ChemStructure | null;
  brands: BrandName[];
  brands_provenance: Provenance | null;
  excipient_records: ExcipientRecord[];
  excipients_provenance: Provenance | null;

  /** honest audit trail of what could NOT be sourced and why. */
  notes: string[];
}

export interface DrugIndexMeta {
  generated: string;
  generator: string;
  distinct_inns_total: number;
  sourced_count: number;
  sources: string[];
  notes: string;
}

interface DrugIndexFile {
  meta: DrugIndexMeta;
  drugs: Record<string, DrugIndexEntry>;
}

const file = raw as unknown as DrugIndexFile;

export const drugMeta: DrugIndexMeta = file.meta;

/** Every sourced drug, ordered by ref_count desc (popularity across the corpus). */
export const drugs: DrugIndexEntry[] = Object.values(file.drugs).sort(
  (a, b) => b.ref_count - a.ref_count || a.inn.localeCompare(b.inn),
);

/** Lookup by INN (lowercase key, exactly as referenced in the TCRs). */
export const drugsByInn: Map<string, DrugIndexEntry> = new Map(
  drugs.map((d) => [d.inn, d]),
);

/** True when an entry carries a small-molecule chemical structure (vs a biologic/large molecule). */
export function hasStructure(d: DrugIndexEntry): boolean {
  return d.structure != null;
}

/** True when at least one labeled product published an inactive-ingredient list. */
export function hasExcipients(d: DrugIndexEntry): boolean {
  return d.excipient_records.some((r) => r.excipients.length > 0);
}
