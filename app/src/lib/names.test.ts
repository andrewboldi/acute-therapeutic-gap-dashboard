import { describe, expect, it } from "vitest";
import { brandNames, chemicalName, firmName, ingredientName, listJoin, materialName, plural } from "./names";

describe("ingredientName", () => {
  it("lowercases FDA capitals and keeps standard abbreviations", () => {
    expect(ingredientName("HEPARIN SODIUM")).toBe("heparin sodium");
    expect(ingredientName("FD&C YELLOW NO. 6")).toBe("FD&C yellow No. 6");
    expect(ingredientName("SODIUM CHLORIDE, USP")).toBe("sodium chloride, USP");
  });
  it("keeps type letters, grades, stereo prefixes and isotopes in capitals", () => {
    expect(ingredientName("SODIUM STARCH GLYCOLATE TYPE A POTATO")).toBe("sodium starch glycolate type A potato");
    expect(ingredientName("POVIDONE K30")).toBe("povidone K30");
    expect(ingredientName("MAGNESIUM ALUMINUM SILICATE TYPE IIA")).toBe("magnesium aluminum silicate type IIA");
    expect(ingredientName("MAGNESIUM ALUMINOMETASILICATE TYPE I-B")).toBe("magnesium aluminometasilicate type I-B");
    expect(ingredientName("L-ARGININE")).toBe("L-arginine");
    expect(ingredientName("WATER O-18")).toBe("water O-18");
  });
  it("lowers co-, sn- and w/w, which chemists write in lower case", () => {
    expect(ingredientName("POLY(DL-LACTIC-CO-GLYCOLIC ACID), (50:50; 15000 MW)")).toBe("poly(DL-lactic-co-glycolic acid), (50:50; 15000 MW)");
    expect(ingredientName("1,2-DISTEAROYL-SN-GLYCERO-3-PHOSPHOCHOLINE")).toBe("1,2-distearoyl-sn-glycero-3-phosphocholine");
    expect(ingredientName("CROSSPOLYMER (40/60 W/W; 1000000 PA.S)")).toBe("crosspolymer (40/60 w/w; 1000000 pa.s)");
  });
  it("leaves mixed case alone", () => {
    expect(ingredientName("water")).toBe("water");
    expect(ingredientName("Crude Heparin")).toBe("Crude Heparin");
  });
});

describe("firmName", () => {
  it("title-cases shouting firm names with legal forms in their usual case", () => {
    expect(firmName("CHANGZHOU QIANHONG BIO PHARMA CO LTD")).toBe("Changzhou Qianhong Bio Pharma Co Ltd");
    expect(firmName("ASPEN OSS B.V.")).toBe("Aspen Oss B.V.");
    expect(firmName("BAXTER HEALTHCARE CORPORATION")).toBe("Baxter Healthcare Corporation");
    expect(firmName("SMITH-JONES GMBH")).toBe("Smith-Jones GmbH");
  });
  it("leaves mixed case alone", () => {
    expect(firmName("Amphastar Nanjing Pharmaceuticals, Inc.")).toBe("Amphastar Nanjing Pharmaceuticals, Inc.");
  });
});

describe("materialName", () => {
  it("formats the binomial and adds the everyday name", () => {
    expect(materialName("SUS SCROFA INTESTINAL MUCOSA")).toBe("Sus scrofa (pig) intestinal mucosa");
    expect(materialName("BOS TAURUS LUNG")).toBe("Bos taurus (cattle) lung");
  });
  it("only changes case for anything else", () => {
    expect(materialName("Crude Heparin")).toBe("Crude Heparin");
    expect(materialName("4-CHLOROBENZOIC ACID")).toBe("4-chlorobenzoic acid".replace(/^./, (c) => c.toUpperCase()));
  });
});

describe("chemicalName", () => {
  it("lowers shouted names but keeps formulas, codes and locants", () => {
    expect(chemicalName("7-AMINOCEPHALOSPORANIC ACID")).toBe("7-aminocephalosporanic acid");
    expect(chemicalName("HCN")).toBe("HCN");
    expect(chemicalName("HI")).toBe("HI");
    expect(chemicalName("K2CO3")).toBe("K2CO3");
    expect(chemicalName("SN-38")).toBe("SN-38");
    expect(chemicalName("1H-TETRAZOLE-1-ACETYL CHLORIDE")).toBe("1H-tetrazole-1-acetyl chloride");
    expect(chemicalName("N,N-DIMETHYLFORMAMIDE")).toBe("N,N-dimethylformamide");
  });
  it("reads o-, m- and p- as ortho, meta and para", () => {
    expect(chemicalName("4-(P-CHLOROPHENYL)-4-PIPERIDINOL")).toBe("4-(p-chlorophenyl)-4-piperidinol");
  });
  it("lowers short words and multiplying prefixes", () => {
    expect(chemicalName("2,3-BIS (3-PYRIDYL)-2,3-BUTANEDIOL")).toBe("2,3-bis (3-pyridyl)-2,3-butanediol");
    expect(chemicalName("OIL OF WINTERGREEN")).toBe("oil of wintergreen");
  });
  it("keeps mixed case as written", () => {
    expect(chemicalName("D(-)-α-aminobenzyl-penicillin")).toBe("D(-)-α-aminobenzyl-penicillin");
    expect(chemicalName("POCl3")).toBe("POCl3");
  });
});

describe("plural and listJoin", () => {
  it("writes counts and lists in plain English", () => {
    expect(plural(1, "firm")).toBe("1 firm");
    expect(plural(1200, "country", "countries")).toBe("1,200 countries");
    expect(listJoin(["a", "b", "c"])).toBe("a, b and c");
    expect(listJoin(["a"])).toBe("a");
  });
});

describe("brandNames", () => {
  it("leaves out generic products named after the drug and merges spellings", () => {
    expect(
      brandNames(
        ["piperacillin and tazobactam", "Piperacillin and Tazobactam", "ZOSYN", "Zosyn", "Piperacillin And Tazobactam"],
        "piperacillin",
      ),
    ).toEqual(["Zosyn"]);
  });
  it("keeps brands when the drug name is too short to be a safe stem", () => {
    expect(brandNames(["Bicillin"], "bic")).toEqual(["Bicillin"]);
  });
});
