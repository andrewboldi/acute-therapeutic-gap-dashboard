import { describe, expect, it } from "vitest";
import type { StartingMaterial } from "@acute/shared";
import { groupByQuote, markParts } from "./materials";

const S = "Hazardous Substances Data Bank (HSDB), via PubChem";
const U = "https://pubchem.ncbi.nlm.nih.gov/source/hsdb/1";
const SENTENCE =
  "4-chloro-2-nitroaniline is first acetylated with acetic anhydride to give 1-acetamido-4-chloro-2-nitrobenzene.";
const m = (name: string, role: StartingMaterial["role"], quote = SENTENCE, url = U): StartingMaterial => ({ name, role, quote, source: S, url });

describe("groupByQuote", () => {
  it("shows a shared sentence once, naming its materials in the sentence's order", () => {
    const groups = groupByQuote([
      m("acetic anhydride", "reagent"),
      m("1-acetamido-4-chloro-2-nitrobenzene", "intermediate"),
      m("4-chloro-2-nitroaniline", "starting material"),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.items.map((i) => i.name)).toEqual([
      "4-chloro-2-nitroaniline",
      "acetic anhydride",
      "1-acetamido-4-chloro-2-nitrobenzene",
    ]);
  });

  it("folds a clause into the longer quote it comes from, but only from the same source", () => {
    const groups = groupByQuote([
      m("4-chloro-2-nitroaniline", "starting material"),
      m("acetic anhydride", "reagent", "acetylated with acetic anhydride"),
      m("acetic anhydride", "reagent", "acetylated with acetic anhydride", "https://dailymed.nlm.nih.gov/x"),
    ]);
    expect(groups.map((g) => g.items.length)).toEqual([2, 1]);
    expect(groups[0]!.quote).toBe(SENTENCE);
  });
});

describe("markParts", () => {
  it("puts each mention at an odd index, matching case-insensitively, longest name first", () => {
    expect(markParts("Phthalic anhydride is reacted with phenylacetic acid", ["phthalic anhydride", "phenylacetic acid", "acid"])).toEqual([
      "",
      "Phthalic anhydride",
      " is reacted with ",
      "phenylacetic acid",
      "",
    ]);
  });

  it("treats names as plain text, not patterns", () => {
    expect(markParts("from D(-)-α-aminobenzyl-penicillin.", ["D(-)-α-aminobenzyl-penicillin"])).toEqual([
      "from ",
      "D(-)-α-aminobenzyl-penicillin",
      ".",
    ]);
  });
});
