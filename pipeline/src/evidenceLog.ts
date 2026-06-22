// Append-only provenance log. Every EvidenceRef that backs a written cell is
// recorded with its retrieval stamp — an immutable audit trail (§11 provenance).
import { appendFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { EvidenceRef } from "@acute/shared";

export class EvidenceLog {
  constructor(private readonly file: string) {}

  append(disease_id: string, field: string, ref: EvidenceRef): void {
    const dir = dirname(this.file);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const line = JSON.stringify({
      disease_id,
      field,
      source_type: ref.source_type,
      authority_tier: ref.authority_tier,
      citation: ref.citation,
      doi_pmid: ref.doi_pmid,
      url: ref.url,
      corpus_tag: ref.corpus_tag,
      retrieved: ref.retrieved,
    });
    appendFileSync(this.file, `${line}\n`);
  }
}
