// The single artifact the SPA reads (data/dashboard.json) and its sub-types.
import type { CellState, DiseaseNode, ExcludedCondition, TCR } from "./types";

export interface SystemContribution {
  system: string;
  contribution: number;
}

export interface CSystemResult {
  value: number; // Σ w_i R_i⋆ over built diseases (weights renormalized to built)
  perSystem: SystemContribution[];
}

export interface Coverage {
  total_nodes: number;
  built_nodes: number;
  total_tcrs: number;
  byState: Record<CellState, number>;
  unbuilt: { id: string; name: string }[];
}

export interface Dashboard {
  generated: string;
  drug_facts_retrieved: string;
  ontology: DiseaseNode[];
  weights: Record<string, number>;
  excluded: ExcludedCondition[];
  tcrs: TCR[];
  coverage: Coverage;
  cSystem: {
    strict: CSystemResult; // biosimilars NOT generic, include shortaged
    biosim: CSystemResult; // biosimilars treated as generic
  };
}
