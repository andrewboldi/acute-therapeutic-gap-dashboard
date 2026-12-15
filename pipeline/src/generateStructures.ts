/**
 * Pre-generate local 2D structure SVGs for every small-molecule drug.
 *
 * The drug detail UI previously embedded a PubChem depiction PNG, which renders
 * blank/white for some CIDs. Instead we draw the structure ourselves with RDKit
 * (WASM, run here in Node) from the SMILES already stored in data/drugs.json,
 * and write one self-contained SVG per drug into app/public/structures/.
 *
 * Anti-hallucination: we ONLY draw structures whose SMILES is present in the
 * data. We never invent a structure. SMILES that RDKit cannot parse are skipped
 * and reported, not faked.
 *
 * Run:  npx tsx pipeline/src/generateStructures.ts
 */
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { RDKitLoader } from "@rdkit/rdkit";
import { tidySvg } from "./supply/svg";

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "../..");

const DATA_PATH = resolve(repoRoot, "data/drugs.json");
const OUT_DIR = resolve(repoRoot, "app/public/structures");
const SVG_W = 320;
const SVG_H = 240;

/** Slugify an INN into a filename-safe stem. MUST match the slug() in the UI. */
function slug(inn: string): string {
  return inn
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

interface ChemStructure {
  smiles: string | null;
}
interface DrugEntry {
  inn: string;
  structure: ChemStructure | null;
}
interface DrugFile {
  drugs: Record<string, DrugEntry>;
}

async function main(): Promise<void> {
  // The package's main (dist/RDKit_minimal.js) is an Emscripten UMD bundle; in
  // Node, require() returns the initRDKitModule factory. Point locateFile at the
  // shipped .wasm so it loads outside a browser.
  const initRDKitModule = require("@rdkit/rdkit") as RDKitLoader;
  const wasmPath = require.resolve("@rdkit/rdkit/dist/RDKit_minimal.wasm");
  const RDKit = await initRDKitModule({ locateFile: () => wasmPath });

  const file = JSON.parse(readFileSync(DATA_PATH, "utf8")) as DrugFile;
  const entries = Object.values(file.drugs);

  mkdirSync(OUT_DIR, { recursive: true });

  let generated = 0;
  const failures: string[] = [];

  for (const entry of entries) {
    const smiles = entry.structure?.smiles;
    if (!smiles) continue; // biologics / no structure — nothing to draw

    const mol = RDKit.get_mol(smiles);
    if (!mol) {
      failures.push(`${entry.inn} (RDKit could not parse: ${smiles})`);
      continue;
    }
    try {
      const svg = mol.get_svg(SVG_W, SVG_H);
      writeFileSync(resolve(OUT_DIR, `${slug(entry.inn)}.svg`), tidySvg(svg), "utf8");
      generated += 1;
    } finally {
      mol.delete();
    }
  }

  console.log(`\nStructure SVGs written to ${OUT_DIR}`);
  console.log(`  generated: ${generated}`);
  console.log(`  failed:    ${failures.length}`);
  if (failures.length > 0) {
    console.log("  failures:");
    for (const f of failures) console.log(`    - ${f}`);
  }
}

main().catch((err) => {
  console.error("generateStructures failed:", err);
  process.exit(1);
});
