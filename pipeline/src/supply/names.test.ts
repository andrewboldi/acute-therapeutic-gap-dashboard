import { describe, expect, it } from "vitest";
import { coreTokens, normFirm, productContains, productMatches } from "./names";

const a = (substance: string, moiety: string | null = null) => ({ substance, moiety });

describe("productMatches — is this FDA product the drug the treatment names?", () => {
  it("ignores salt forms", () => {
    expect(productMatches([a("HEPARIN SODIUM", "HEPARIN")], "heparin")).toBe(true);
    expect(productMatches([a("CEFTRIAXONE SODIUM", "CEFTRIAXONE")], "ceftriaxone sodium")).toBe(true);
    expect(productMatches([a("DEXAMETHASONE SODIUM PHOSPHATE", "DEXAMETHASONE PHOSPHATE")], "dexamethasone")).toBe(true);
    expect(productMatches([a("EPINEPHRINE BITARTRATE", "EPINEPHRINE")], "epinephrine")).toBe(true);
  });

  it("rejects combination products for a single drug", () => {
    expect(
      productMatches([a("CIPROFLOXACIN HYDROCHLORIDE", "CIPROFLOXACIN"), a("DEXAMETHASONE", "DEXAMETHASONE")], "dexamethasone"),
    ).toBe(false);
    expect(productMatches([a("LIDOCAINE HYDROCHLORIDE", "LIDOCAINE"), a("EPINEPHRINE", "EPINEPHRINE")], "epinephrine")).toBe(false);
  });

  it("matches combination drugs only with exactly the same components", () => {
    const pt = [a("PIPERACILLIN SODIUM", "PIPERACILLIN"), a("TAZOBACTAM SODIUM", "TAZOBACTAM")];
    expect(productMatches(pt, "piperacillin-tazobactam")).toBe(true);
    expect(productMatches([pt[0]!], "piperacillin-tazobactam")).toBe(false);
    expect(
      productMatches(
        [a("AMPHETAMINE ASPARTATE MONOHYDRATE", "AMPHETAMINE"), a("DEXTROAMPHETAMINE SULFATE", "DEXTROAMPHETAMINE")],
        "amphetamine aspartate; amphetamine sulfate; dextroamphetamine saccharate; dextroamphetamine sulfate",
      ),
    ).toBe(true);
  });

  it("keeps distinct molecules distinct", () => {
    expect(productMatches([a("INSULIN LISPRO", "INSULIN LISPRO")], "insulin glargine")).toBe(false);
    expect(productMatches([a("TENOFOVIR DISOPROXIL FUMARATE", "TENOFOVIR DISOPROXIL")], "tenofovir alafenamide")).toBe(false);
    expect(productMatches([a("ZINC OXIDE", "ZINC OXIDE")], "zinc")).toBe(false);
    expect(productMatches([a("ZINC SULFATE", "ZINC CATION")], "zinc")).toBe(true);
  });

  it("compares full names for mineral salts whose every word is a counter-ion", () => {
    expect(coreTokens("sodium bicarbonate").size).toBe(0);
    expect(productMatches([a("SODIUM BICARBONATE", "BICARBONATE ION")], "sodium bicarbonate")).toBe(true);
    expect(productMatches([a("SODIUM CHLORIDE", "CHLORIDE ION")], "sodium bicarbonate")).toBe(false);
    expect(productMatches([a("MAGNESIUM SULFATE HEPTAHYDRATE", "MAGNESIUM CATION")], "magnesium sulfate")).toBe(true);
  });

  it("falls back to the substance name when the moiety name differs (penicillin G benzathine)", () => {
    expect(productMatches([a("PENICILLIN G BENZATHINE", "PENICILLIN G")], "penicillin g benzathine")).toBe(true);
  });

  it("never matches an empty product", () => {
    expect(productMatches([], "heparin")).toBe(false);
  });
});

describe("normFirm — exact company-name matching across FDA files", () => {
  it("drops legal forms and punctuation", () => {
    expect(normFirm("Nanjing King-Friend Biochemical Pharmaceutical Co., Ltd.")).toBe(
      normFirm("Nanjing King-Friend Biochemical Pharmaceutical Co., Ltd"),
    );
    expect(normFirm("Aspen Oss B.V.")).toBe("aspen oss");
    expect(normFirm("ANIMEX FOODS SP Z O O ODDZIAL")).toBe("animex foods oddzial");
    expect(normFirm("Biofer, SpA")).toBe("biofer");
  });
  it("treats & and 'and' the same", () => {
    expect(normFirm("Smith & Nephew")).toBe(normFirm("Smith and Nephew"));
  });
});

describe("productContains — is the drug one component of this product?", () => {
  const a = (...names: string[]) => names.map((n) => ({ substance: n, moiety: null }));
  it("finds a drug inside a combination, ignoring salts", () => {
    expect(productContains(a("PIPERACILLIN SODIUM", "TAZOBACTAM SODIUM"), "piperacillin")).toBe(true);
    expect(productContains(a("ETONOGESTREL", "ETHINYL ESTRADIOL"), "ethinyl estradiol")).toBe(true);
  });
  it("does not match a different drug that shares no whole name", () => {
    expect(productContains(a("ESTRADIOL"), "ethinyl estradiol")).toBe(false);
    expect(productContains(a("TAZOBACTAM SODIUM"), "piperacillin")).toBe(false);
    // a whole active must match: estradiol is not ethinyl estradiol
    expect(productContains(a("ETHINYL ESTRADIOL", "NORETHINDRONE"), "estradiol")).toBe(false);
  });
  it("never matches an empty product", () => {
    expect(productContains([], "piperacillin")).toBe(false);
  });
});

describe("FDA's four-letter biologic suffixes", () => {
  it("treat a suffixed biologic or biosimilar as the same drug", () => {
    expect([...coreTokens("ADALIMUMAB-ATTO")]).toEqual(["adalimumab"]);
    expect(productMatches([a("delandistrogene moxeparvovec-rokl")], "delandistrogene moxeparvovec")).toBe(true);
    expect(productMatches([a("pegfilgrastim-jmdb")], "pegfilgrastim")).toBe(true);
  });
  it("leave other hyphenated names alone", () => {
    expect([...coreTokens("co-trimoxazole")]).toEqual(["co", "trimoxazole"]);
    expect([...coreTokens("beta-carotene")]).toEqual(["beta", "carotene"]);
  });
});
