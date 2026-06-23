// Fail-closed TCR writer (§9). validateTCR enforces structure + Axioms 1,2,4;
// deriveState then sets the cell state from the data itself (the writer is the
// source of truth, not the caller). Order of precedence:
//   review (a source conflict)  >  unverifiable (patent/generic not traceable)
//   >  provisional (SoC lacks Tier-1/2)  >  verified
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { CellState, TCR } from "@acute/shared";
import { socState } from "../engines/socState";
import type { EvidenceLog } from "../evidenceLog";
import { validateTCR } from "./validate";

export function stratumKey(tcr: TCR): string {
  const s = tcr.stratum;
  return [s.line_of_therapy, s.biomarker, s.stage, s.population].filter(Boolean).join("|");
}

export function deriveState(tcr: TCR): CellState {
  const refs = [
    ...tcr.frontier_soc.evidence,
    ...(tcr.generic_best?.evidence ?? []),
    ...tcr.guideline_anchor,
  ];
  // A surfaced source conflict blocks the "verified" badge (Axiom 7).
  if (refs.some((r) => r.verification?.status === "conflict")) return "review";

  // Any generic component whose availability could not be traced → unverifiable.
  const gb = tcr.generic_best;
  if (gb && gb.drugs.some((d) => d.generic_status.generic_available === null)) {
    return "unverifiable";
  }

  // Otherwise the SoC tier decides verified vs provisional — count BOTH the
  // frontier cell's own evidence and the record's guideline_anchor (the guideline
  // backing the SoC, which agents often place there rather than inline).
  return socState([...tcr.frontier_soc.evidence, ...tcr.guideline_anchor]).state;
}

export interface WriteOpts {
  tcrDir: string;
  log: EvidenceLog;
}

/** Validate, derive state, persist JSON, append every EvidenceRef to the log. */
export function writeTCR(input: unknown, opts: WriteOpts): TCR {
  const validated = validateTCR(input);
  const tcr: TCR = { ...validated, state: deriveState(validated) };

  if (!existsSync(opts.tcrDir)) mkdirSync(opts.tcrDir, { recursive: true });
  const raw = `${tcr.disease_id}__${stratumKey(tcr)}`.replace(/[^\w.-]+/g, "_");
  // Cap filename length (some agents use paragraph-length stratum fields); append
  // a short stable hash so distinct long strata don't collide.
  let hash = 0;
  for (let i = 0; i < raw.length; i++) hash = (hash * 31 + raw.charCodeAt(i)) >>> 0;
  const safeName = raw.length > 150 ? `${raw.slice(0, 140)}_${hash.toString(36)}` : raw;
  writeFileSync(join(opts.tcrDir, `${safeName}.json`), JSON.stringify(tcr, null, 2));

  const sections: Array<[string, TCR["frontier_soc"]["evidence"]]> = [
    ["frontier_soc", validated.frontier_soc.evidence],
    ["generic_best", validated.generic_best?.evidence ?? []],
    ["guideline_anchor", validated.guideline_anchor],
  ];
  for (const [field, refs] of sections) {
    for (const ref of refs) opts.log.append(tcr.disease_id, field, ref);
  }
  return tcr;
}
