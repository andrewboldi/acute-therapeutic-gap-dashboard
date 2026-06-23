// §4 — Generic availability G(d) = 1[t_now > t_cliff]·1[N_gen ≥ 1]·1[¬S].
// Pure function over pre-resolved connector facts (the orchestrator fetches).
// Any term that is UNVERIFIABLE propagates → available:null, cell_state
// "unverifiable" (A0.2: never guess). The biologic branch implements the
// treat_biosimilars_as_generic toggle (351(k) ≠ ANDA).
import type { CellState, EvidenceRef, GenericStatus, Modality } from "@acute/shared";
import { type Unverifiable, isUnverifiable } from "../connectors/cache";

export interface DrugFacts {
  inn: string;
  modality: Modality;
  // small-molecule path
  tCliff?: string | Unverifiable; // ISO date
  nGen?: number | Unverifiable; // marketed ANDA count
  // biologic path
  exclusivityExpiry?: string | Unverifiable;
  biosimilarsMarketed?: number | Unverifiable;
  /** ≥2 independent marketed manufacturers of an off-patent biologic (multi-source). */
  multiSource?: boolean | Unverifiable;
  // shared
  shortage?: boolean | Unverifiable;
  evidence?: EvidenceRef[];
}

export interface GOpts {
  treatBiosimilarsAsGeneric: boolean;
  now: Date;
}

export interface GTerms {
  tCliffPassed: boolean | null;
  hasMarketed: boolean | null;
  notShortage: boolean | null;
}

export interface GResult {
  available: boolean | null; // null = unverifiable
  terms: GTerms;
  status: GenericStatus;
  evidence: EvidenceRef[];
  cell_state: CellState;
}

const val = <T>(v: T | Unverifiable | undefined): T | null =>
  v === undefined || isUnverifiable(v) ? null : v;

const isBio = (m: Modality) => m === "biologic" || m === "cell_gene";

function buildStatus(
  d: DrugFacts,
  available: boolean | null,
  retrieved: string,
  evidence: EvidenceRef[],
): GenericStatus {
  return {
    generic_available: available,
    n_anda_marketed: isBio(d.modality) ? null : (val(d.nGen) as number | null),
    biosimilars_marketed: isBio(d.modality) ? (val(d.biosimilarsMarketed) as number | null) : null,
    in_shortage: val(d.shortage) as boolean | null,
    sources: evidence,
    retrieved,
  };
}

export function G(d: DrugFacts, opts: GOpts): GResult {
  const nowISO = opts.now.toISOString().slice(0, 10);
  const evidence = d.evidence ?? [];
  const shortage = val(d.shortage);
  const notShortage = shortage === null ? null : !shortage;

  // Multi-source exception: an off-patent biologic with ≥2 independent marketed
  // manufacturers (e.g. regular insulin: Lilly/Baxter/MannKind) is generically
  // available regardless of the biosimilar toggle — competition without a formal
  // 351(k) biosimilar. Availability then turns only on shortage.
  if (isBio(d.modality) && val(d.multiSource) === true) {
    const available = notShortage === null ? null : notShortage;
    return {
      available,
      terms: { tCliffPassed: true, hasMarketed: true, notShortage },
      status: buildStatus(d, available, nowISO, evidence),
      evidence,
      cell_state: notShortage === null ? "unverifiable" : "verified",
    };
  }

  // Strict policy: a biologic whose only competition is biosimilars is NOT a
  // generic — fails G definitively (we know its modality), so this is verified.
  if (isBio(d.modality) && !opts.treatBiosimilarsAsGeneric) {
    return {
      available: false,
      terms: { tCliffPassed: null, hasMarketed: false, notShortage },
      status: buildStatus(d, false, nowISO, evidence),
      evidence,
      cell_state: "verified",
    };
  }

  const cliff = isBio(d.modality) ? val(d.exclusivityExpiry) : val(d.tCliff);
  const marketed = isBio(d.modality) ? val(d.biosimilarsMarketed) : val(d.nGen);
  const hasMarketed = marketed === null ? null : marketed >= 1;

  // A marketed generic/biosimilar cannot exist before the cliff falls, so its
  // existence ENTAILS t_now > t_cliff. The Orange/Purple Book cliff date is then
  // explanatory (the date, and the narrative when N_gen = 0) rather than a
  // separate gate — availability turns on marketed count + shortage.
  let tCliffPassed: boolean | null;
  if (hasMarketed === true) tCliffPassed = true;
  else if (cliff !== null) tCliffPassed = nowISO > cliff;
  else tCliffPassed = null;

  const terms: GTerms = { tCliffPassed, hasMarketed, notShortage };

  // Undeterminable only when the gating facts (marketed count, shortage) are
  // unverifiable — NOT merely because a cliff date is missing.
  const undeterminable = hasMarketed === null || notShortage === null;
  const available = undeterminable ? null : hasMarketed && notShortage;

  return {
    available,
    terms,
    status: buildStatus(d, available, nowISO, evidence),
    evidence,
    cell_state: undeterminable ? "unverifiable" : "verified",
  };
}
