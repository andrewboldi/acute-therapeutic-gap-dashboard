// Starting materials named in the sources, kept only when verified word for word.
//
// Reading free-text manufacturing notes for chemical names needs judgment, so
// candidates are proposed by a reader (a person or a language model) working
// from `dump`. Nothing a reader proposes reaches the site unless `ingest`
// confirms that its quote appears verbatim in one of the drug's source texts
// and that the material's name appears in that quote. Source and URL always
// come from the matched text, never from the reader.
//
//   npx tsx pipeline/src/supply/materials.ts dump <out.json>
//   npx tsx pipeline/src/supply/materials.ts check <candidates.json>
//   npx tsx pipeline/src/supply/materials.ts ingest <dir-of-candidate-json-files>
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { StartingMaterial, StartingMaterialRole, SupplyChainFile } from "@acute/shared";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const CHAIN = join(ROOT, "data", "supply-chain.json");
export const STARTING_FILE = join(ROOT, "data", "supply", "starting-materials.json");

export const ROLES: StartingMaterialRole[] = [
  "starting material",
  "reagent",
  "intermediate",
  "biological source",
  "resolving agent",
  "other",
];

export interface SourceText {
  text: string;
  source: string;
  url: string;
}

export interface Candidate {
  inn: string;
  name: string;
  role: string;
  quote: string;
}

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

export type Verdict = { ok: true; material: StartingMaterial } | { ok: false; reason: string };

/** Keep a candidate only if its quote is in a source text and names the material. */
export function verifyCandidate(c: Candidate, texts: SourceText[]): Verdict {
  const quote = squash(c.quote ?? "");
  const name = squash(c.name ?? "");
  if (!ROLES.includes(c.role as StartingMaterialRole)) return { ok: false, reason: `unknown role "${c.role}"` };
  if (name.length < 2) return { ok: false, reason: "no name" };
  if (quote.length < 12) return { ok: false, reason: "quote too short" };
  if (!quote.toLowerCase().includes(name.toLowerCase())) return { ok: false, reason: "name not in quote" };
  const hit = texts.find((t) => squash(t.text).includes(quote));
  if (!hit) return { ok: false, reason: "quote not found verbatim in any source" };
  return { ok: true, material: { name, role: c.role as StartingMaterialRole, quote, source: hit.source, url: hit.url } };
}

/** The texts a drug's materials may be quoted from: process notes and label statements. */
export function sourceTexts(file: SupplyChainFile, inn: string): SourceText[] {
  const d = file.drugs[inn];
  if (!d) return [];
  return [
    ...d.made.notes
      .filter((n) => !n.citationOnly)
      .map((n) => ({ text: n.text, source: `${n.source}, via PubChem`, url: n.url ?? n.pubchemUrl })),
    ...d.made.label.map((l) => ({ text: l.text, source: "FDA label on DailyMed", url: l.url })),
  ];
}

function main(): void {
  const [cmd, arg] = process.argv.slice(2);
  const file = JSON.parse(readFileSync(CHAIN, "utf8")) as SupplyChainFile;
  if (cmd === "dump" && arg) {
    const work = Object.keys(file.drugs)
      .map((inn) => ({ inn, texts: sourceTexts(file, inn).map((t, i) => ({ i, text: t.text })) }))
      .filter((w) => w.texts.length > 0);
    writeFileSync(arg, JSON.stringify(work, null, 1));
    console.log(`${work.length} drugs with source text → ${arg}`);
    return;
  }
  if (cmd === "check" && arg) {
    const cands = JSON.parse(readFileSync(arg, "utf8")) as Candidate[];
    let bad = 0;
    for (const c of cands) {
      const v = verifyCandidate(c, sourceTexts(file, c.inn));
      if (!v.ok) {
        bad++;
        console.log(`REJECTED ${c.inn} | ${c.name} | ${v.reason}`);
      }
    }
    console.log(`${cands.length - bad} of ${cands.length} pass`);
    return;
  }
  if (cmd === "ingest" && arg) {
    const out: Record<string, StartingMaterial[]> = {};
    const rejects: Record<string, number> = {};
    let kept = 0;
    for (const f of readdirSync(arg).filter((f) => f.endsWith(".json"))) {
      const cands = JSON.parse(readFileSync(join(arg, f), "utf8")) as Candidate[];
      for (const c of cands) {
        const v = verifyCandidate(c, sourceTexts(file, c.inn));
        if (!v.ok) {
          rejects[v.reason] = (rejects[v.reason] ?? 0) + 1;
          continue;
        }
        const list = (out[c.inn] ??= []);
        if (list.some((m) => m.name.toLowerCase() === v.material.name.toLowerCase() && m.role === v.material.role)) continue;
        list.push(v.material);
        kept++;
      }
    }
    mkdirSync(dirname(STARTING_FILE), { recursive: true });
    writeFileSync(STARTING_FILE, JSON.stringify(out, null, 1));
    console.log(`kept ${kept} materials for ${Object.keys(out).length} drugs → ${STARTING_FILE}`);
    console.log("rejected:", rejects);
    return;
  }
  console.error("usage: materials.ts dump <out.json> | check <candidates.json> | ingest <dir>");
  process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
