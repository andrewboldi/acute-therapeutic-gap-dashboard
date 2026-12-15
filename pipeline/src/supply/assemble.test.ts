import { describe, expect, it } from "vitest";
import { assembleDrug, type HarvestInfo } from "./assemble";
import type { BulkListing } from "./bulk";
import { parseRegistry } from "./registry";
import type { SplRecord } from "./spl";

const reg = parseRegistry(
  [
    "FEI_NUMBER\tDUNS_NUMBER\tFIRM_NAME\tADDRESS\tEXPIRATION_DATE\tOPERATIONS\tREGISTRANT_NAME",
    "1\t111\tPlant US\t1 Main St, Ohio (OH) 1, United States (USA)\t\tMANUFACTURE\tPlant US",
    "2\t222\tPlant IN\tPlot 1, Gujarat 1, India (IND)\t\tMANUFACTURE\tPlant IN",
    "3\t333\tShenzhen Hepalink Pharmaceutical Group Co., Ltd.\tShenzhen 1, China (CHN)\t\tAPI MANUFACTURE\tShenzhen Hepalink Pharmaceutical Group Co., Ltd.",
  ].join("\n"),
);

const h: HarvestInfo = {
  target: "heparin",
  form: null,
  acceptAll: false,
  matchedProducts: 5,
  applications: 2,
  companies: 2,
  ndcUrls: ["u"],
  setids: ["a", "b", "c"],
};

const hep = (inactive: string[]) => ({
  ndc: "1",
  name: "Heparin",
  form: "INJECTION, SOLUTION",
  actives: [{ name: "HEPARIN SODIUM", unii: "ZZ45AB24CA", moiety: "HEPARIN", moietyUnii: "T2410KM04A" }],
  inactives: inactive.map((n) => ({ name: n, unii: `U-${n}` })),
});

const rec = (setid: string, est: SplRecord["establishments"], products: SplRecord["products"]): SplRecord => ({
  setid,
  version: 1,
  effective: "20260101",
  docType: "HUMAN PRESCRIPTION DRUG LABEL",
  labeler: { name: "L", duns: "9" },
  products,
  establishments: est,
});

const bulk: BulkListing[] = [
  { productNdc: "1", kind: "active", listedName: "Heparin Sodium", substances: ["HEPARIN SODIUM"], supplier: "Shenzhen Hepalink Pharmaceutical Group Co.,Ltd.", startDate: null },
  { productNdc: "2", kind: "active", listedName: "heparin sodium", substances: ["HEPARIN SODIUM"], supplier: "Shenzhen Hepalink Pharmaceutical Group Co., Ltd", startDate: null },
  { productNdc: "3", kind: "crude", listedName: "Crude Heparin", substances: ["HEPARIN SODIUM"], supplier: "Unregistered Farm Co", startDate: null },
  { productNdc: "4", kind: "active", listedName: "Enoxaparin", substances: ["ENOXAPARIN SODIUM"], supplier: "Other", startDate: null },
];

describe("assembleDrug", () => {
  const records = [
    rec("a", [{ duns: "111", name: "Plant US", operations: ["ANALYSIS", "MANUFACTURE"] }], [hep(["SODIUM CHLORIDE", "WATER"])]),
    rec("b", [{ duns: "222", name: "Plant IN", operations: ["MANUFACTURE"] }, { duns: "333", name: "Hepalink", operations: ["API MANUFACTURE"] }], [hep(["WATER", "BENZYL ALCOHOL"])]),
    rec("c", [{ duns: "999", name: "Repacker", operations: ["REPACK", "RELABEL"] }], [hep(["WATER"])]),
    // a label whose only product is a different drug is ignored entirely
    rec("d", [{ duns: "444", name: "X", operations: ["MANUFACTURE"] }], [
      { ndc: "2", name: "Enox", form: "INJECTION", actives: [{ name: "ENOXAPARIN SODIUM", unii: "E", moiety: "ENOXAPARIN", moietyUnii: "E2" }], inactives: [] },
    ]),
  ];
  const d = assembleDrug("heparin", h, records, reg, bulk);

  it("counts labels read and labels that name a maker", () => {
    expect(d.fda.labelsRead).toBe(3);
    expect(d.fda.labelsWithMakers).toBe(2);
  });

  it("keeps each site with its operations, drops repack-only sites and other drugs' sites", () => {
    expect(d.sites.map((s) => s.duns).sort()).toEqual(["111", "222", "333"]);
    expect(d.sites.find((s) => s.duns === "111")?.ops).toEqual(["ANALYSIS", "MANUFACTURE"]);
  });

  it("names the active ingredient itself: moiety and exact forms", () => {
    expect(d.components).toHaveLength(1);
    expect(d.components[0]).toMatchObject({ moiety: "HEPARIN", moietyUnii: "T2410KM04A" });
    expect(d.components[0]!.forms).toEqual([{ name: "HEPARIN SODIUM", unii: "ZZ45AB24CA", products: 3 }]);
  });

  it("dedupes suppliers across spelling variants and finds their country by registered name", () => {
    const s = d.components[0]!.suppliers;
    expect(s).toHaveLength(2);
    expect(s[0]).toMatchObject({ kind: "active", country: "CHN" });
    expect(s[1]).toMatchObject({ kind: "crude", firm: "Unregistered Farm Co", country: null, listed: ["Crude Heparin"] });
  });

  it("counts inactive ingredients per product, most common first", () => {
    expect(d.inactive[0]).toEqual({ name: "WATER", unii: "U-WATER", products: 3 });
    expect(d.inactiveProducts).toBe(3);
  });

  it("falls back to the treatment's name when no label matched", () => {
    const none = assembleDrug("heparin", h, [], reg, bulk);
    expect(none.components[0]!.moiety).toBe("heparin");
    expect(none.components[0]!.suppliers.length).toBe(2);
    expect(none.sites).toEqual([]);
  });
});

describe("assembleDrug for a drug sold only in combination", () => {
  const pipTazo = {
    ndc: "9",
    name: "Piperacillin and Tazobactam",
    form: "INJECTION, POWDER, FOR SOLUTION",
    actives: [
      { name: "PIPERACILLIN SODIUM", unii: "M98T69Q7HP", moiety: "PIPERACILLIN", moietyUnii: "X00B0D5O0E" },
      { name: "TAZOBACTAM SODIUM", unii: "UXA545ABTT", moiety: "TAZOBACTAM", moietyUnii: "SE10G96M8W" },
    ],
    inactives: [{ name: "EDETATE DISODIUM", unii: "7FLD91C86K" }],
  };
  const records = [rec("z", [{ duns: "111", name: "Plant US", operations: ["MANUFACTURE"] }], [pipTazo])];
  const d = assembleDrug("piperacillin", { ...h, target: "piperacillin", mode: "combination" }, records, reg, []);
  it("keeps the drug's own component and names its partners", () => {
    expect(d.components.map((c) => c.moiety)).toEqual(["PIPERACILLIN"]);
    expect(d.combinedWith).toEqual(["TAZOBACTAM"]);
  });
  it("still counts the sites and inactive ingredients of those products", () => {
    expect(d.sites.map((s) => s.duns)).toEqual(["111"]);
    expect(d.inactive.map((i) => i.name)).toEqual(["EDETATE DISODIUM"]);
    expect(d.blendSuppliers).toEqual([]);
  });
});


describe("assembleDrug groups an ingredient once, whatever moiety FDA files it under", () => {
  const salt = (name: string, moiety: string | null, unii = `U-${name}`) => ({ name, unii, moiety, moietyUnii: moiety ? `M-${moiety}` : null });
  const product = (actives: ReturnType<typeof salt>[]) => ({ ndc: "1", name: "x", form: "INJECTION, SOLUTION", actives, inactives: [] });
  const saltBulk: BulkListing[] = [
    { productNdc: "9", kind: "active", listedName: "Sodium Chloride", substances: ["SODIUM CHLORIDE"], supplier: "Salt Works", startDate: null },
    { productNdc: "8", kind: "active", listedName: "Magnesium Sulfate", substances: ["MAGNESIUM SULFATE HEPTAHYDRATE"], supplier: "Epsom Co", startDate: null },
  ];

  it("merges a salt filed under its ions (and without a moiety) into one component with its suppliers", () => {
    const records = [
      rec("s1", [], [product([salt("SODIUM CHLORIDE", "SODIUM CATION"), salt("SODIUM CHLORIDE", "CHLORIDE ION")])]),
      rec("s2", [], [product([salt("SODIUM CHLORIDE", null)])]),
    ];
    const d = assembleDrug("sodium chloride", { ...h, target: "sodium chloride" }, records, reg, saltBulk);
    expect(d.components).toHaveLength(1);
    expect(d.components[0]!.forms).toEqual([{ name: "SODIUM CHLORIDE", unii: "U-SODIUM CHLORIDE", products: 2 }]);
    expect(d.components[0]!.suppliers.map((s) => s.firm)).toEqual(["Salt Works"]);
  });

  it("finds suppliers for a hydrate filed under its cation", () => {
    const records = [rec("m1", [], [product([salt("MAGNESIUM SULFATE HEPTAHYDRATE", "MAGNESIUM CATION")])])];
    const d = assembleDrug("magnesium sulfate", { ...h, target: "magnesium sulfate" }, records, reg, saltBulk);
    expect(d.components.map((c) => c.moiety)).toEqual(["MAGNESIUM SULFATE HEPTAHYDRATE"]);
    expect(d.components[0]!.suppliers.map((s) => s.firm)).toEqual(["Epsom Co"]);
  });

  it("keeps each salt of a mixture separate", () => {
    const records = [
      rec("lr", [], [
        product([
          salt("SODIUM CHLORIDE", "SODIUM CATION"),
          salt("SODIUM CHLORIDE", "CHLORIDE ION"),
          salt("SODIUM LACTATE", "LACTIC ACID"),
          salt("POTASSIUM CHLORIDE", "POTASSIUM CATION"),
        ]),
      ]),
    ];
    const d = assembleDrug("lr", { ...h, target: "sodium chloride sodium lactate potassium chloride", acceptAll: true }, records, reg, saltBulk);
    expect(d.components.map((c) => c.forms.map((f) => f.name).join()).sort()).toEqual(["POTASSIUM CHLORIDE", "SODIUM CHLORIDE", "SODIUM LACTATE"]);
  });

  it("merges a drug's moiety with its salt when one label gives no moiety", () => {
    const records = [
      rec("h1", [], [product([salt("HEPARIN SODIUM", "HEPARIN")])]),
      rec("h2", [], [product([salt("HEPARIN SODIUM", null)])]),
    ];
    const d = assembleDrug("heparin", h, records, reg, []);
    expect(d.components.map((c) => [c.moiety, c.moietyUnii, c.forms[0]!.products])).toEqual([["HEPARIN", "M-HEPARIN", 2]]);
  });
});
