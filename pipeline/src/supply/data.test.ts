// Checks on the published data itself (data/supply-chain.json and the drawings
// beside it), so a rebuild cannot quietly ship something inconsistent.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { SupplyChainFile } from "@acute/shared";
import { STARTING_FILE, sourceTexts, verifyCandidate } from "./materials";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const raw = readFileSync(join(ROOT, "data", "supply-chain.json"), "utf8");
const file = JSON.parse(raw) as SupplyChainFile;
const SVG_DIR = join(ROOT, "app", "public", "structures", "unii");

describe("data/supply-chain.json", () => {
  it("publishes no email addresses (the FDA registry lists contact people; they stay out)", () => {
    expect(raw.match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) ?? []).toEqual([]);
  });

  it("counts the drawings it actually has, and has a drawing for each one it claims", () => {
    const drawn = Object.entries(file.substances).filter(([, s]) => s.structure);
    expect(file.meta.counts.structuresDrawn).toBe(drawn.length);
    const missing = drawn.filter(([unii]) => !existsSync(join(SVG_DIR, `${unii}.svg`))).map(([u]) => u);
    expect(missing).toEqual([]);
    const extra = readdirSync(SVG_DIR).filter((f) => !file.substances[f.replace(/\.svg$/, "")]?.structure);
    expect(extra).toEqual([]);
  });

  it("ships drawings in the tidied form", () => {
    const untidy = readdirSync(SVG_DIR).filter((f) => !readFileSync(join(SVG_DIR, f), "utf8").startsWith("<svg xmlns="));
    expect(untidy).toEqual([]);
  });

  it("points every drug's sites at a known site, and every country at a known country", () => {
    const badSites: string[] = [];
    const badCountries = new Set<string>();
    for (const d of Object.values(file.drugs)) {
      for (const s of d.sites) if (!file.sites[s.duns]) badSites.push(`${d.inn}: ${s.duns}`);
      for (const c of d.components) for (const s of c.suppliers) if (s.country && !file.countries[s.country]) badCountries.add(s.country);
    }
    for (const s of Object.values(file.sites)) if (s.country && !file.countries[s.country]) badCountries.add(s.country);
    expect(badSites).toEqual([]);
    expect([...badCountries]).toEqual([]);
  });

  it("only lists starting materials whose quote is in that drug's own sources", () => {
    const bad: string[] = [];
    for (const d of Object.values(file.drugs)) {
      for (const m of d.made.startingMaterials) {
        const v = verifyCandidate({ inn: d.inn, ...m }, sourceTexts(file, d.inn));
        if (!v.ok || v.material.url !== m.url) bad.push(`${d.inn}: ${m.name}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("carries every verified starting material into the drug it belongs to", () => {
    const starting = JSON.parse(readFileSync(STARTING_FILE, "utf8")) as Record<string, unknown[]>;
    for (const [inn, list] of Object.entries(starting)) expect(file.drugs[inn]?.made.startingMaterials.length, inn).toBe(list.length);
  });
});
