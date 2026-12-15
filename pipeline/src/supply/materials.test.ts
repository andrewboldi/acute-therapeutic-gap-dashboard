import { describe, expect, it } from "vitest";
import { verifyCandidate } from "./materials";

const texts = [
  {
    text: "Prepared by condensation of 4-chlorobenzoyl chloride with\n  2-methyl-5-methoxyindole-3-acetic acid in pyridine.",
    source: "Hazardous Substances Data Bank (HSDB), via PubChem",
    url: "https://pubchem.ncbi.nlm.nih.gov/source/hsdb/1",
  },
  { text: "Heparin sodium derived from porcine intestinal mucosa.", source: "FDA label on DailyMed", url: "https://dailymed/x" },
];

describe("verifyCandidate", () => {
  it("keeps a material whose quote is verbatim in a source, taking source and URL from that text", () => {
    const v = verifyCandidate(
      {
        inn: "indomethacin",
        name: "4-chlorobenzoyl chloride",
        role: "starting material",
        quote: "condensation of 4-chlorobenzoyl chloride with 2-methyl-5-methoxyindole-3-acetic acid",
      },
      texts,
    );
    expect(v).toEqual({
      ok: true,
      material: {
        name: "4-chlorobenzoyl chloride",
        role: "starting material",
        quote: "condensation of 4-chlorobenzoyl chloride with 2-methyl-5-methoxyindole-3-acetic acid",
        source: "Hazardous Substances Data Bank (HSDB), via PubChem",
        url: "https://pubchem.ncbi.nlm.nih.gov/source/hsdb/1",
      },
    });
  });

  it("rejects a quote that was paraphrased", () => {
    const v = verifyCandidate(
      { inn: "x", name: "4-chlorobenzoyl chloride", role: "starting material", quote: "made from 4-chlorobenzoyl chloride and an indole" },
      texts,
    );
    expect(v).toEqual({ ok: false, reason: "quote not found verbatim in any source" });
  });

  it("rejects a name the quote does not contain", () => {
    const v = verifyCandidate({ inn: "x", name: "pyridine hydrochloride", role: "reagent", quote: "acetic acid in pyridine" }, texts);
    expect(v).toEqual({ ok: false, reason: "name not in quote" });
  });

  it("rejects roles outside the list", () => {
    const v = verifyCandidate({ inn: "x", name: "pyridine", role: "solvent", quote: "acetic acid in pyridine" }, texts);
    expect(v.ok).toBe(false);
  });

  it("matches across line breaks in the source", () => {
    const v = verifyCandidate(
      { inn: "x", name: "2-methyl-5-methoxyindole-3-acetic acid", role: "starting material", quote: "with 2-methyl-5-methoxyindole-3-acetic acid in pyridine" },
      texts,
    );
    expect(v.ok).toBe(true);
  });
});
