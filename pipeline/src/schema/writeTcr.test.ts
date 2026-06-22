import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import type { EvidenceRef, TCR } from "@acute/shared";
import { EvidenceLog } from "../evidenceLog";
import { deriveState, writeTCR } from "./writeTcr";

function ev(tier: number, conflict = false): EvidenceRef {
  return {
    source_type: tier === 1 ? "guideline" : "rct",
    authority_tier: tier as EvidenceRef["authority_tier"],
    citation: "source",
    url: "https://example",
    retrieved: "2026-06-22",
    corpus_tag: "pmc",
    verification: conflict
      ? { method: "x-check", concurring_sources: 1, conflicting_sources: 1, status: "conflict" }
      : undefined,
  };
}

function drug(available: boolean | null) {
  return {
    inn: "d",
    modality: "small_molecule" as const,
    patent_status: {
      orange_book_patents: [],
      cliff_date: available === null ? null : "2005-01-01",
      sources: [],
      retrieved: "2026-06-22",
    },
    generic_status: {
      generic_available: available,
      n_anda_marketed: available ? 5 : 0,
      biosimilars_marketed: null,
      in_shortage: false,
      sources: [],
      retrieved: "2026-06-22",
    },
  };
}

function regimen(evidence: EvidenceRef[], available: boolean | null) {
  return {
    drugs: [drug(available)],
    mechanism_class: "m",
    efficacy: { endpoint: "e", value: 1, comparator: "c0" },
    safety: { key_toxicities: [] },
    status: "guideline_preferred" as const,
    evidence,
  };
}

function makeTCR(opts: { frontierTier: number; conflict?: boolean; genericAvailable: boolean | null }): TCR {
  return {
    disease_id: "anaphylaxis",
    stratum: { line_of_therapy: "1L", population: "adult" },
    frontier_soc: regimen([ev(opts.frontierTier, opts.conflict)], true),
    generic_best: regimen([ev(1)], opts.genericAvailable),
    emerging: [],
    gap: {
      endpoint_compared: "e",
      efficacy_retention: 1,
      evidence_quality: "head_to_head",
      gap_class: "NEGLIGIBLE",
    },
    guideline_anchor: [ev(1)],
    confidence: 0.9,
    last_verified: "2026-06-22",
    state: "verified",
  } as TCR;
}

test("source conflict → review (blocks verified)", () => {
  expect(deriveState(makeTCR({ frontierTier: 1, conflict: true, genericAvailable: true }))).toBe("review");
});

test("generic component unverifiable → unverifiable", () => {
  expect(deriveState(makeTCR({ frontierTier: 1, genericAvailable: null }))).toBe("unverifiable");
});

test("frontier only tier-3 → provisional", () => {
  expect(deriveState(makeTCR({ frontierTier: 3, genericAvailable: true }))).toBe("provisional");
});

test("clean tier-1 SoC + available generic → verified", () => {
  expect(deriveState(makeTCR({ frontierTier: 1, genericAvailable: true }))).toBe("verified");
});

test("writeTCR persists file, overrides state from data, appends evidence log", () => {
  const dir = mkdtempSync(join(tmpdir(), "tcr-"));
  const logFile = join(dir, "evidence-log.ndjson");
  const log = new EvidenceLog(logFile);
  const tcr = writeTCR(makeTCR({ frontierTier: 3, genericAvailable: true }), {
    tcrDir: join(dir, "tcrs"),
    log,
  });
  expect(tcr.state).toBe("provisional"); // derived, overriding the input's "verified"
  expect(existsSync(logFile)).toBe(true);
  const lines = readFileSync(logFile, "utf8").trim().split("\n");
  expect(lines.length).toBeGreaterThanOrEqual(3); // frontier + generic + anchor refs
});
