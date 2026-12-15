import { describe, expect, it } from "vitest";
import type { Dashboard, DrugChain, SupplyChainFile } from "@acute/shared";
import {
  allPlaces,
  concentration,
  countryDrugs,
  countryIndex,
  firmKey,
  groupPlaces,
  ingredientIndex,
  ingredientKey,
  sourceNames,
  suppliersOfIngredient,
  tiers,
  usesByInn,
} from "./chain";

function drug(inn: string, over: Partial<DrugChain> = {}): DrugChain {
  return {
    inn,
    modality: "small_molecule",
    fda: { products: 10, applications: 2, companies: 2, labelsRead: 2, labelsWithMakers: 1, queryUrls: [] },
    forms: [{ form: "INJECTION, SOLUTION", products: 10 }],
    sites: [],
    components: [],
    blendSuppliers: [],
    inactive: [],
    inactiveProducts: 0,
    made: { notes: [], patents: [], label: [], startingMaterials: [] },
    ...over,
  };
}

const heparin = drug("heparin", {
  sites: [
    { duns: "1", ops: ["MANUFACTURE", "PACK"], labels: 3 },
    { duns: "2", ops: ["API MANUFACTURE"], labels: 1 },
    { duns: "3", ops: ["ANALYSIS"], labels: 1 },
  ],
  components: [
    {
      moiety: "HEPARIN",
      moietyUnii: "T2410KM04A",
      forms: [{ name: "HEPARIN SODIUM", unii: "ZZ45AB24CA", products: 8 }],
      suppliers: [
        { firm: "Aspen Oss B.V.", country: "NLD", listed: ["Heparin Sodium"], kind: "active" },
        { firm: "ASPEN OSS BV", country: "NLD", listed: ["Heparin"], kind: "active" },
        { firm: "Pharma China Co., Ltd.", country: "CHN", listed: ["Heparin sodium"], kind: "active" },
        { firm: "Crude Maker Inc", country: "CHN", listed: ["Crude Heparin"], kind: "crude" },
        { firm: "Mystery Firm", country: null, listed: ["Heparin"], kind: "active" },
      ],
    },
  ],
  inactive: [
    { name: "SODIUM CHLORIDE", unii: "451W47IQ8X", products: 4 },
    { name: "water", unii: "059QF0KO0R", products: 8 },
  ],
  inactiveProducts: 8,
  made: {
    notes: [],
    patents: [],
    label: [],
    startingMaterials: [
      { name: "porcine intestinal mucosa", role: "biological source", quote: "q", source: "s", url: "u" },
      { name: "sodium nitrite", role: "reagent", quote: "q", source: "s", url: "u" },
    ],
  },
});

const saline = drug("sodium chloride", {
  sites: [{ duns: "1", ops: ["MANUFACTURE"], labels: 1 }],
  components: [
    { moiety: "SODIUM CATION", moietyUnii: "LYR4M0NH37", forms: [{ name: "SODIUM CHLORIDE", unii: "451W47IQ8X", products: 5 }], suppliers: [] },
  ],
  inactive: [{ name: "water", unii: "059QF0KO0R", products: 5 }],
  inactiveProducts: 5,
});

const file: SupplyChainFile = {
  meta: { generated: "2026-12-14", sources: [], counts: {} },
  countries: { USA: "United States", NLD: "Netherlands", CHN: "China", IND: "India" },
  sites: {
    "1": { name: "Fill Finish LLC", country: "USA" },
    "2": { name: "API Works Pvt Ltd", country: "IND" },
    "3": { name: "Test Lab", country: "USA" },
  },
  substances: {
    ZZ45AB24CA: {
      unii: "ZZ45AB24CA", name: "HEPARIN SODIUM", class: "polymer", formula: null, mw: null, sourceType: "ANIMAL",
      parent: { name: "SUS SCROFA INTESTINAL MUCOSA", unii: "P1" }, organism: null, parts: [], components: [], structure: false,
    },
  },
  drugs: { heparin, "sodium chloride": saline },
};

describe("firmKey", () => {
  it("treats punctuation, case and legal forms as the same firm", () => {
    expect(firmKey("Aspen Oss B.V.")).toBe(firmKey("ASPEN OSS BV"));
    expect(firmKey("Pharma China Co., Ltd.")).toBe("pharma china");
  });
});

describe("groupPlaces", () => {
  it("counts a firm once per country and prefers label evidence", () => {
    const p = groupPlaces([
      { iso: "USA", firm: { name: "Acme Inc", basis: "registered" } },
      { iso: "USA", firm: { name: "ACME INC.", basis: "label" } },
      { iso: "IND", firm: { name: "B", basis: "label" } },
    ]);
    // equal counts fall back to country-code order
    expect(p).toEqual([
      { iso: "IND", firms: [{ name: "B", basis: "label" }] },
      { iso: "USA", firms: [{ name: "ACME INC.", basis: "label" }] },
    ]);
  });
  it("keeps firms without a country in their own group", () => {
    const p = groupPlaces([{ iso: null, firm: { name: "X", basis: "registered" } }]);
    expect(p[0]!.iso).toBeNull();
  });
});

describe("tiers", () => {
  const t = tiers(file, heparin);
  it("finished drug = sites a label names as manufacturing it", () => {
    expect(t.finished.places).toEqual([{ iso: "USA", firms: [{ name: "Fill Finish LLC", basis: "label" }] }]);
    expect(t.finished.names).toEqual([{ text: "INJECTION, SOLUTION" }]);
  });
  it("active ingredient = label API sites + registered active suppliers, de-duplicated", () => {
    const byIso = Object.fromEntries(t.active.places.map((p) => [p.iso, p.firms.map((f) => f.name)]));
    expect(byIso).toEqual({
      NLD: ["Aspen Oss B.V."],
      CHN: ["Pharma China Co., Ltd."],
      IND: ["API Works Pvt Ltd"],
      null: ["Mystery Firm"],
    });
    expect(t.active.firmCount).toBe(4);
    expect(t.active.names).toEqual([{ text: "HEPARIN SODIUM", key: "ZZ45AB24CA" }]);
  });
  it("made from = crude suppliers' countries; testing labs are not makers", () => {
    expect(t.source.places).toEqual([{ iso: "CHN", firms: [{ name: "Crude Maker Inc", basis: "registered" }] }]);
    expect(t.finished.places.flatMap((p) => p.firms.map((f) => f.name))).not.toContain("Test Lab");
  });
});

describe("sourceNames", () => {
  it("lists the registry's parent material, then starting materials, then crude listings; skips reagents", () => {
    expect(sourceNames(file, heparin).map((n) => n.text)).toEqual([
      "SUS SCROFA INTESTINAL MUCOSA",
      "porcine intestinal mucosa",
      "Crude Heparin",
    ]);
  });
  it("is empty when no source names anything", () => {
    expect(sourceNames(file, saline)).toEqual([]);
  });
});

describe("countryIndex", () => {
  it("maps each country to the drugs that depend on it, per tier", () => {
    const idx = countryIndex(file);
    const usa = idx.get("USA")!;
    expect([...usa.tiers.finished.keys()].sort()).toEqual(["heparin", "sodium chloride"]);
    expect(usa.tiers.active.size).toBe(0);
    expect([...countryDrugs(idx.get("CHN")!)]).toEqual(["heparin"]);
    expect(idx.get("CHN")!.tiers.source.has("heparin")).toBe(true);
    expect(idx.has("null")).toBe(false);
  });
});

describe("ingredientIndex", () => {
  const idx = ingredientIndex(file);
  it("joins one ingredient across drugs, as active in one and inactive in another", () => {
    const nacl = idx.get("451W47IQ8X")!;
    expect(nacl.active).toEqual([{ inn: "sodium chloride", products: 5, of: 10 }]);
    expect(nacl.inactive).toEqual([{ inn: "heparin", products: 4, of: 8 }]);
  });
  it("sorts inactive uses by the share of products that contain it", () => {
    expect(idx.get("059QF0KO0R")!.inactive.map((u) => u.inn)).toEqual(["heparin", "sodium chloride"]);
  });
  it("counts a drug once when its ingredient is filed under two components", () => {
    const salt = drug("saline", {
      components: [
        { moiety: "SODIUM CATION", moietyUnii: null, forms: [{ name: "SODIUM CHLORIDE", unii: "451W47IQ8X", products: 3 }], suppliers: [] },
        { moiety: "CHLORIDE ION", moietyUnii: null, forms: [{ name: "SODIUM CHLORIDE", unii: "451W47IQ8X", products: 4 }], suppliers: [] },
      ],
    });
    const idx = ingredientIndex({ ...file, drugs: { saline: salt } });
    expect(idx.get("451W47IQ8X")!.active).toEqual([{ inn: "saline", products: 4, of: 10 }]);
  });
  it("keys an ingredient without a UNII by its name", () => {
    expect(ingredientKey(null, "Crude Heparin, USP")).toBe("name-crude-heparin-usp");
  });
  it("collects suppliers of an ingredient across drugs", () => {
    expect(suppliersOfIngredient(file, "ZZ45AB24CA").map((s) => s.firm)).toEqual([
      "Aspen Oss B.V.",
      "Pharma China Co., Ltd.",
      "Crude Maker Inc",
      "Mystery Firm",
    ]);
  });
});

describe("usesByInn", () => {
  const reg = (inns: string[]) =>
    ({ drugs: inns.map((inn) => ({ inn })), evidence: [] }) as unknown as Dashboard["tcrs"][number]["frontier_soc"];
  const d = {
    tcrs: [
      { disease_id: "pe", frontier_soc: reg(["heparin"]), generic_best: reg(["heparin"]), emerging: [] },
      { disease_id: "pe", frontier_soc: reg(["alteplase"]), generic_best: null, emerging: [reg(["heparin", "x"])] },
      { disease_id: "acs", frontier_soc: reg(["heparin", "aspirin"]), generic_best: null, emerging: [] },
    ],
  } as unknown as Dashboard;
  it("lists each condition once with every stratum and role the drug appears in", () => {
    expect(usesByInn(d).get("heparin")).toEqual([
      { diseaseId: "pe", strata: [0, 1], roles: ["frontier", "generic", "emerging"] },
      { diseaseId: "acs", strata: [0], roles: ["frontier"] },
    ]);
  });
});

describe("allPlaces", () => {
  it("counts each firm once per country across drugs", () => {
    const fin = allPlaces(file, "finished");
    expect(fin).toEqual([{ iso: "USA", firms: [{ name: "Fill Finish LLC", basis: "label" }] }]);
  });
});

describe("concentration", () => {
  const one = (inn: string, suppliers: { firm: string; country: string | null }[]) =>
    drug(inn, {
      components: [
        {
          moiety: inn.toUpperCase(),
          moietyUnii: null,
          forms: [],
          suppliers: suppliers.map((s) => ({ ...s, listed: [], kind: "active" as const })),
        },
      ],
    });
  const f: SupplyChainFile = {
    ...file,
    drugs: {
      solo: one("solo", [{ firm: "Only Co", country: "IND" }]),
      twins: one("twins", [{ firm: "A", country: "CHN" }, { firm: "B", country: "CHN" }]),
      spread: one("spread", [{ firm: "A", country: "CHN" }, { firm: "C", country: "ITA" }]),
      murky: one("murky", [{ firm: "A", country: "CHN" }, { firm: "D", country: null }]),
      none: one("none", []),
    },
  };
  it("finds one-firm and one-country active ingredients and skips unprovable ones", () => {
    const c = concentration(f);
    expect(c.oneFirm).toEqual([{ inn: "solo", firms: 1, iso: "IND" }]);
    expect(c.oneCountry).toEqual([{ inn: "twins", firms: 2, iso: "CHN" }]);
  });
});
