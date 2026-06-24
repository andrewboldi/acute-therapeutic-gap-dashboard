// Phase 4 finalize — turn raw agent output (data/tcrs-raw/*.json) into the
// authoritative dashboard. For each raw TCR: compute C_cell, run the fail-closed
// writeTCR (validates + derives state + logs), then aggregate burden weights,
// coverage, and C_system (strict + biosimilar). Emits data/dashboard.json.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
  type Dashboard,
  type EvidenceRef,
  TIER_WEIGHTS,
  type TCR,
  recomputeCSystem,
} from "@acute/shared";
import { coverage } from "./aggregate";
import { auditDoD } from "./audit";
import { type Unverifiable, cached, isUnverifiable } from "./connectors/cache";
import { type FirstGenericDate, firstAndaApprovalDate } from "./connectors/openFda";
import { cConfidence, decayFor } from "./engines/confidence";
import { bestTier } from "./engines/socState";
import { EvidenceLog } from "./evidenceLog";
import { ACUTE_NODES, EXCLUDED } from "./ontology/acute";
import { writeTCR } from "./schema/writeTcr";

const ROOT = process.cwd();
const RAW_DIR = join(ROOT, "data", "tcrs-raw");
const DATA_DIR = join(ROOT, "data");

interface RawNode {
  name: string;
  system: string;
  type?: "disease" | "symptom" | "syndrome";
  description?: string; // plain-language: how this disease works (pathophysiology)
  lifestyle_modifiable?: boolean;
  chronicity?: "acute" | "chronic";
}

interface RawFile {
  disease_id: string;
  node?: RawNode; // present for conditions NOT in the acute seed (agent-defined)
  burden?: { dalys: number | null; mortality?: number | null; evidence?: EvidenceRef };
  tcrs: TCR[];
}

/** Distinct strata across a raw file's TCRs. */
function strataOf(r: RawFile) {
  const seen = new Set<string>();
  const out: TCR["stratum"][] = [];
  for (const t of r.tcrs) {
    const k = JSON.stringify(t.stratum);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(t.stratum);
    }
  }
  return out.length ? out : [{ line_of_therapy: "1L" }];
}

/** Build a DiseaseNode from an agent-provided node block + burden + strata. */
export function nodeFromRaw(r: RawFile): import("@acute/shared").DiseaseNode {
  const n = r.node!;
  const lifestyle = n.lifestyle_modifiable ?? false;
  return {
    id: r.disease_id,
    name: n.name,
    system: n.system,
    type: n.type ?? "disease",
    description: n.description,
    burden: {
      dalys: r.burden?.dalys ?? null,
      mortality: r.burden?.mortality ?? null,
      evidence: r.burden?.evidence,
      unverified: r.burden?.dalys == null,
    },
    inclusion: {
      acute: n.chronicity !== "chronic",
      drug_is_frontier: !lifestyle,
      not_lifestyle_substitutable: !lifestyle,
    },
    strata: strataOf(r),
    lifestyle_modifiable: lifestyle,
    chronicity: n.chronicity ?? "acute",
  };
}

const normInn = (s: string) => s.toLowerCase().replace(/[-\s]+/g, " ").trim();
const firstWord = (s: string) => normInn(s).split(" ")[0] ?? "";

/** Build inn → {since, note} from drug-facts, indexed by full name AND moiety. */
function shortageMap(dataDir: string): Map<string, { since?: string; note?: string }> {
  const m = new Map<string, { since?: string; note?: string }>();
  const file = join(dataDir, "drug-facts.json");
  if (!existsSync(file)) return m;
  const drugs = JSON.parse(readFileSync(file, "utf8")).drugs as Record<string, {
    shortage?: boolean;
    shortage_since?: string;
    shortage_note?: string;
  }>;
  for (const [inn, f] of Object.entries(drugs)) {
    if (f.shortage !== true) continue;
    const detail = { since: f.shortage_since, note: f.shortage_note };
    m.set(normInn(inn), detail);
    if (!m.has(firstWord(inn))) m.set(firstWord(inn), detail);
  }
  return m;
}

/** inn → {count, source} for off-patent biologics with ≥2 independent makers. */
function multiSourceMap(dataDir: string): Map<string, { count?: number; source?: string }> {
  const m = new Map<string, { count?: number; source?: string }>();
  const file = join(dataDir, "drug-facts.json");
  if (!existsSync(file)) return m;
  const drugs = JSON.parse(readFileSync(file, "utf8")).drugs as Record<string, {
    multi_source?: boolean;
    multi_source_count?: number;
    multi_source_source?: string;
  }>;
  for (const [inn, f] of Object.entries(drugs)) {
    if (f.multi_source !== true) continue;
    const detail = { count: f.multi_source_count, source: f.multi_source_source };
    m.set(normInn(inn), detail);
    if (!m.has(firstWord(inn))) m.set(firstWord(inn), detail);
  }
  return m;
}

/**
 * A biologic the agent left generic_available:null (no 351(k) biosimilar) but
 * which openFDA shows has ≥2 independent marketed manufacturers is multi-source
 * generic-available — set true with real Drugs@FDA provenance (e.g. insulin).
 */
function enrichMultiSource(
  tcr: TCR,
  map: Map<string, { count?: number; source?: string }>,
  retrieved: string,
): void {
  const regimens = [tcr.frontier_soc, tcr.generic_best, ...tcr.emerging].filter(Boolean) as TCR["frontier_soc"][];
  for (const reg of regimens) {
    for (const d of reg.drugs) {
      const isBio = d.modality === "biologic" || d.modality === "cell_gene";
      if (!isBio || d.generic_status?.generic_available !== null) continue;
      const s = map.get(normInn(d.inn)) ?? map.get(firstWord(d.inn));
      if (!s) continue;
      d.generic_status.generic_available = true;
      d.generic_status.sources = [
        ...(d.generic_status.sources ?? []),
        {
          source_type: "fda_label",
          authority_tier: 2,
          citation: `Drugs@FDA: ${s.count ?? "≥2"} independent marketed manufacturers — multi-source off-patent biologic`,
          url: s.source ?? "https://www.accessdata.fda.gov/scripts/cder/daf/",
          retrieved,
          corpus_tag: "openfda",
        },
      ];
    }
  }
}

/** Attach shortage duration + FDA note to every in-shortage drug from openFDA facts. */
function enrichShortage(tcr: TCR, map: Map<string, { since?: string; note?: string }>): void {
  const regimens = [tcr.frontier_soc, tcr.generic_best, ...tcr.emerging].filter(Boolean) as TCR["frontier_soc"][];
  for (const reg of regimens) {
    for (const d of reg.drugs) {
      if (d.generic_status?.in_shortage !== true) continue;
      const s = map.get(normInn(d.inn)) ?? map.get(firstWord(d.inn));
      if (s) {
        d.generic_status.shortage_since = s.since ?? null;
        d.generic_status.shortage_note = s.note ?? null;
      }
    }
  }
}

/** A drug eligible for a first-generic date: a marketed-generic small molecule. */
function isMarketedGenericSmallMolecule(d: TCR["frontier_soc"]["drugs"][number]): boolean {
  return d.modality === "small_molecule" && d.generic_status?.generic_available === true;
}

/** All distinct INNs (lowercased) across every regimen that qualify for a date. */
function genericInns(tcrs: TCR[]): string[] {
  const seen = new Set<string>();
  for (const tcr of tcrs) {
    const regimens = [tcr.frontier_soc, tcr.generic_best, ...tcr.emerging].filter(Boolean) as TCR["frontier_soc"][];
    for (const reg of regimens) {
      for (const d of reg.drugs) {
        if (isMarketedGenericSmallMolecule(d)) seen.add(normInn(d.inn));
      }
    }
  }
  return [...seen];
}

const cacheKey = (inn: string) => `first-anda_${inn.replace(/[^a-z0-9]+/gi, "_")}`;

/**
 * Resolve the earliest-ANDA approval date for each distinct generic INN, once,
 * from openFDA — cached on disk (gitignored) so re-runs stay polite/idempotent.
 * Returns inn → ISO date for INNs where openFDA carries an approved ANDA.
 * Anti-hallucination: a `null`/UNVERIFIABLE result contributes no entry, so the
 * drug's first_generic_date is simply left unset (never invented).
 */
async function firstGenericDateMap(
  inns: string[],
  fetchImpl: typeof fetch = fetch,
): Promise<Map<string, string>> {
  const m = new Map<string, string>();
  for (const inn of inns) {
    const r = await cached<FirstGenericDate | Unverifiable>(cacheKey(inn), 30, () =>
      firstAndaApprovalDate(inn, fetchImpl),
    );
    if (!isUnverifiable(r) && r.date) m.set(inn, r.date);
  }
  return m;
}

/**
 * Set generic_status.first_generic_date (so the UI can show "generic since YYYY")
 * for every marketed-generic small molecule whose earliest ANDA date openFDA
 * carries, with Drugs@FDA provenance appended.
 */
function enrichFirstGenericDate(tcr: TCR, map: Map<string, string>, retrieved: string): void {
  const regimens = [tcr.frontier_soc, tcr.generic_best, ...tcr.emerging].filter(Boolean) as TCR["frontier_soc"][];
  for (const reg of regimens) {
    for (const d of reg.drugs) {
      if (!isMarketedGenericSmallMolecule(d)) continue;
      const date = map.get(normInn(d.inn)) ?? map.get(firstWord(d.inn));
      if (!date || d.generic_status.first_generic_date) continue; // never overwrite an agent-set date
      d.generic_status.first_generic_date = date;
      d.generic_status.sources = [
        ...(d.generic_status.sources ?? []),
        {
          source_type: "fda_label",
          authority_tier: 2,
          citation: `Drugs@FDA: first generic (earliest approved ANDA) on ${date}`,
          url: `https://api.fda.gov/drug/drugsfda.json?search=openfda.generic_name:%22${encodeURIComponent(d.inn)}%22+AND+application_number:ANDA*`,
          retrieved,
          corpus_tag: "openfda",
        },
      ];
    }
  }
}

/** C_cell = T · A · R_ec from a record's own evidence + verification + age. */
function computeConfidence(tcr: TCR, system: string): number {
  const bt = bestTier(tcr.frontier_soc.evidence);
  const tierWeight = bt ? TIER_WEIGHTS[bt] : 0.4;

  const allRefs = [
    ...tcr.frontier_soc.evidence,
    ...(tcr.generic_best?.evidence ?? []),
    ...tcr.guideline_anchor,
  ];
  const checked = allRefs.filter((r) => r.verification);
  let concur = 0;
  for (const r of checked) {
    const v = r.verification!;
    if (v.status === "concur") concur += 1;
    else if (v.status === "single") concur += 0.5;
  }
  // If nothing was cross-checked, use a modest single-source agreement of 0.6.
  const nConcur = checked.length === 0 ? 0.6 : concur;
  const nSources = checked.length === 0 ? 1 : checked.length;

  // Recency tracks VERIFICATION freshness, not the landmark trial's publication
  // age — a 2010 pivotal RCT is still the controlling source for current SoC, not
  // "stale". Freshly verified records (last_verified = now) keep recency ≈ 1; the
  // staleness scheduler (Phase 6) re-queues records as last_verified ages.
  const lvYear = Number(tcr.last_verified.slice(0, 4)) || 2026;
  const ageYears = Math.max(0, 2026 - lvYear);

  const c = cConfidence({
    tier_weight: tierWeight,
    n_concur: nConcur,
    n_sources: nSources,
    source_age_years: ageYears,
    lambda: decayFor(system),
  });
  return Number(c.toFixed(3));
}

async function main(): Promise<void> {
  const files = existsSync(RAW_DIR)
    ? readdirSync(RAW_DIR).filter((f) => f.endsWith(".json"))
    : [];
  const raws: RawFile[] = files.map((f) => JSON.parse(readFileSync(join(RAW_DIR, f), "utf8")));

  // Ontology = the acute seed (with burden attached) + any agent-defined nodes
  // from raw files not in the seed (open-ended expansion).
  const burdenByDisease = new Map(raws.map((r) => [r.disease_id, r.burden]));
  // Agent-written disease descriptions live in the raw node block even for
  // seeded conditions — merge them onto the seed node (which otherwise lacks one).
  const descByDisease = new Map(
    raws.filter((r) => r.node?.description).map((r) => [r.disease_id, r.node!.description as string]),
  );
  const acuteIds = new Set(ACUTE_NODES.map((n) => n.id));
  const seedNodes = ACUTE_NODES.map((n) => {
    const b = burdenByDisease.get(n.id);
    const description = descByDisease.get(n.id) ?? n.description;
    const base = description ? { ...n, description } : n;
    if (!b) return base;
    return {
      ...base,
      burden: {
        dalys: b.dalys ?? null,
        mortality: b.mortality ?? null,
        evidence: b.evidence,
        unverified: b.dalys == null,
      },
    };
  });
  const agentNodes = raws.filter((r) => r.node && !acuteIds.has(r.disease_id)).map(nodeFromRaw);
  const nodes = [...seedNodes, ...agentNodes];
  const nodesById = new Map(nodes.map((n) => [n.id, n]));

  // Burden weight basis: prefer ABSOLUTE annual deaths (comparable across acute
  // conditions); fall back to DALYs. Per-capita/CFR figures (<1000) don't qualify
  // → weight 0 (sorted last, plotted off-axis) — honest, never fabricated.
  const basis = new Map<string, number>();
  for (const r of raws) {
    const d = r.burden?.dalys ?? null;
    const m = r.burden?.mortality ?? null;
    basis.set(r.disease_id, m != null && m > 1000 ? m : d != null && d > 1000 ? d : 0);
  }
  const totalBasis = [...basis.values()].reduce((s, x) => s + x, 0);
  const weights = new Map(
    nodes.map((n) => [n.id, totalBasis > 0 ? (basis.get(n.id) ?? 0) / totalBasis : 0] as const),
  );

  // Idempotent outputs: clear prior tcrs + log.
  rmSync(join(DATA_DIR, "tcrs"), { recursive: true, force: true });
  rmSync(join(DATA_DIR, "evidence-log.ndjson"), { force: true });
  const log = new EvidenceLog(join(DATA_DIR, "evidence-log.ndjson"));

  const shortages = shortageMap(DATA_DIR);
  const multiSources = multiSourceMap(DATA_DIR);
  const factsRetrieved = existsSync(join(DATA_DIR, "drug-facts.json"))
    ? JSON.parse(readFileSync(join(DATA_DIR, "drug-facts.json"), "utf8")).retrieved
    : "2026-06-22";
  // First-generic dates (earliest ANDA approval) for every distinct marketed-
  // generic small molecule in the corpus, fetched once from openFDA and cached.
  const allRawTcrs = raws.flatMap((r) => r.tcrs);
  const inns = genericInns(allRawTcrs);
  console.log(`Resolving first-generic dates for ${inns.length} distinct generic INNs (openFDA, cached)…`);
  const firstGenDates = await firstGenericDateMap(inns);
  console.log(`  openFDA carried a first-ANDA date for ${firstGenDates.size}/${inns.length} INNs.`);

  const tcrs: TCR[] = [];
  for (const r of raws) {
    const system = nodesById.get(r.disease_id)?.system ?? "Unknown";
    for (const raw of r.tcrs) {
      enrichShortage(raw, shortages);
      enrichMultiSource(raw, multiSources, factsRetrieved);
      enrichFirstGenericDate(raw, firstGenDates, factsRetrieved);
      const withConfidence = { ...raw, confidence: computeConfidence(raw, system) };
      try {
        tcrs.push(writeTCR(withConfidence, { tcrDir: join(DATA_DIR, "tcrs"), log }));
      } catch (e) {
        console.error(`REJECTED ${r.disease_id} / ${JSON.stringify(raw.stratum)}: ${(e as Error).message}`);
      }
    }
  }

  const cov = coverage(nodes, tcrs);
  const strict = recomputeCSystem(tcrs, nodesById, weights, {
    treatBiosimilarsAsGeneric: false,
    excludeShortaged: false,
  });
  const biosim = recomputeCSystem(tcrs, nodesById, weights, {
    treatBiosimilarsAsGeneric: true,
    excludeShortaged: false,
  });

  const driftRetrieved = existsSync(join(DATA_DIR, "drug-facts.json"))
    ? JSON.parse(readFileSync(join(DATA_DIR, "drug-facts.json"), "utf8")).retrieved
    : "unknown";

  const dashboard: Dashboard = {
    generated: new Date().toISOString(),
    drug_facts_retrieved: driftRetrieved,
    ontology: nodes,
    weights: Object.fromEntries(weights),
    excluded: EXCLUDED,
    tcrs,
    coverage: cov,
    cSystem: { strict, biosim },
  };
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(join(DATA_DIR, "dashboard.json"), JSON.stringify(dashboard, null, 2));

  // §13 Definition-of-Done audit over the built data.
  const dod = auditDoD(tcrs);
  writeFileSync(join(DATA_DIR, "dod-report.json"), JSON.stringify(dod, null, 2));

  console.log(
    `Finalized ${tcrs.length} TCRs across ${cov.built_nodes}/${cov.total_nodes} nodes.`,
  );
  console.log(`  C_system  strict=${strict.value.toFixed(3)}  biosimilar=${biosim.value.toFixed(3)}`);
  console.log(`  states:`, cov.byState);
  console.log(
    `  DoD P2-P7: ${dod.passed ? "PASS" : `FAIL (${dod.violations.length})`}` +
      (dod.passed ? "" : `\n   ${dod.violations.join("\n   ")}`),
  );
  if (cov.unbuilt.length) console.log(`  unbuilt (flagged): ${cov.unbuilt.map((u) => u.id).join(", ")}`);
}

if (process.argv[1]?.endsWith("finalize.ts")) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
