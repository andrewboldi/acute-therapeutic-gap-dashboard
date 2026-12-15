import { describe, expect, it } from "vitest";
import { listingsForDrug, parseBulkListings } from "./bulk";

const H =
  "PRODUCTID\tPRODUCTNDC\tPRODUCTTYPENAME\tNONPROPRIETARYNAME\tDOSAGEFORMNAME\tSTARTMARKETINGDATE\tENDMARKETINGDATE\tMARKETINGCATEGORYNAME\tLABELERNAME\tSUBSTANCENAME\tACTIVE_NUMERATOR_STRENGTH\tACTIVE_INGRED_UNIT\tDEASCHEDULE\tLISTING_RECORD_CERTIFIED_THROUGH";
const r = (ndc: string, type: string, name: string, end: string, labeler: string, sub: string) =>
  [`${ndc}_x`, ndc, type, name, "POWDER", "20100101", end, type, labeler, sub, "1", "kg/kg", "", "20271231"].join("\t");

const TEXT = [
  H,
  r("67957-0001", "BULK INGREDIENT", "Heparin Sodium", "", "Shenzhen Hepalink Pharmaceutical Group Co.,Ltd.", "HEPARIN SODIUM"),
  r("11111-0001", "BULK INGREDIENT", "Crude Heparin", "", "Hepac B.V.", "HEPARIN SODIUM"),
  r("22222-0001", "BULK INGREDIENT", "Heparin sodium", "", "Mislabeled Co", "GLUCOSAMINE SULFATE"),
  r("33333-0001", "BULK INGREDIENT", "Heparin Sodium", "20200101", "Gone Ltd", "HEPARIN SODIUM"),
  r("44444-0001", "DRUG FOR FURTHER PROCESSING", "Taurolidine, Heparin", "", "ROVI", "HEPARIN; TAUROLIDINE"),
  r("55555-0001", "HUMAN PRESCRIPTION DRUG", "Heparin", "", "Finished Co", "HEPARIN SODIUM"),
].join("\n");

describe("parseBulkListings", () => {
  const all = parseBulkListings(TEXT, new Date("2026-12-14"));

  it("keeps bulk ingredients and part-made drugs, skips finished products and ended listings", () => {
    expect(all.map((l) => l.productNdc).sort()).toEqual(["11111-0001", "22222-0001", "44444-0001", "67957-0001"]);
  });

  it("classifies crude (upstream) forms and further-processing products", () => {
    const by = Object.fromEntries(all.map((l) => [l.productNdc, l.kind]));
    expect(by["67957-0001"]).toBe("active");
    expect(by["11111-0001"]).toBe("crude");
    expect(by["44444-0001"]).toBe("further_processing");
  });

  it("splits multi-substance listings", () => {
    expect(all.find((l) => l.productNdc === "44444-0001")?.substances).toEqual(["HEPARIN", "TAUROLIDINE"]);
  });
});

describe("listingsForDrug", () => {
  const all = parseBulkListings(TEXT, new Date("2026-12-14"));
  it("matches on the listed substance, not the free-text name", () => {
    const hep = listingsForDrug(all, "heparin").map((l) => l.supplier);
    expect(hep).toContain("Shenzhen Hepalink Pharmaceutical Group Co.,Ltd.");
    expect(hep).toContain("Hepac B.V.");
    expect(hep).not.toContain("Mislabeled Co"); // says heparin, lists glucosamine
    expect(hep).not.toContain("ROVI"); // heparin + taurolidine is a different product
  });
});
