import { describe, expect, it } from "vitest";
import { countryForFirmName, parseCountry, parseRegistry } from "./registry";

// Header + rows in the exact layout of FDA's drls_reg.txt (tab-separated, padded
// cells). Contact columns hold fake values here; the parser must never copy them.
const H =
  " FEI_NUMBER\tDUNS_NUMBER\tFIRM_NAME\tADDRESS\tEXPIRATION_DATE\tOPERATIONS\tESTABLISHMENT_CONTACT_NAME\tESTABLISHMENT_CONTACT_EMAIL\tAGENT_DETAILS\tREGISTRANT_NAME\tREGISTRANT_DUNS\tREGISTRANT_CONTACT_NAME\tREGISTRANT_CONTACT_EMAIL\tEXCLUSION_FLAG";
const row = (fei: string, duns: string, name: string, addr: string, ops: string, reg: string) =>
  [fei, ` ${duns} `, ` ${name} `, ` ${addr} `, " 12/31/2027 ", ` ${ops} `, " Jane Doe ", " jane@example.com ", " agent ", ` ${reg} `, " 1", " John Roe ", " john@example.com ", " N "].join("\t");

const TEXT = [
  H,
  row("0000000360", "271408412", "DSP", "RUE DES GRANDS NAVOIRS, CHAUNY, HAUTS DE FRANCE F-02300, France (FRA)", "API MANUFACTURE", "DSP"),
  row("0000001073", "690535893", "Alps Pharmaceutical Ind. Co., Ltd.", "2-10-50, FURUKAWACHO, Hida-shi, Gifu 509-4241, Japan (JPN)", "API MANUFACTURE; ANALYSIS", "Alps Pharmaceutical Ind. Co., Ltd."),
  row("", "001234567", "Globex Pharma Inc.", "1 Main St, Springfield, Illinois (IL) 62701, United States (USA)", "MANUFACTURE", "Globex Pharma Inc."),
  row("", "009999999", "Globex Pharma Inc.", "Plot 7, Pune, Maharashtra 411001, India (IND)", "MANUFACTURE", "Globex Pharma Inc."),
  row("", "555", "No Country Labs", "somewhere without a code", "PACK", "No Country Labs"),
].join("\r\n");

describe("parseCountry", () => {
  it("reads the ISO3 code and FDA's country name from the end of the address", () => {
    expect(parseCountry("Moneen Road, Castlebar, County Mayo F23 XR63, Ireland (IRL)")).toEqual({ iso3: "IRL", name: "Ireland" });
    expect(parseCountry("3218 Commander Dr, Carrollton, Texas (TX) 75006, United States (USA)")).toEqual({ iso3: "USA", name: "United States" });
    expect(parseCountry("no country here")).toBeNull();
  });
  it("keeps the comma in FDA's 'Korea, South'", () => {
    expect(parseCountry("153, Dadae-ro Saha-gu, Busan, Busan 49393, Korea, South (KOR)")).toEqual({ iso3: "KOR", name: "Korea, South" });
  });
});

describe("parseRegistry", () => {
  const reg = parseRegistry(TEXT);

  it("indexes sites by D-U-N-S without leading zeros", () => {
    expect(reg.byDuns.get("1234567")?.country).toBe("USA");
    expect(reg.byDuns.get("271408412")).toMatchObject({ name: "DSP", country: "FRA", operations: ["API MANUFACTURE"] });
    expect(reg.byDuns.get("690535893")?.operations).toEqual(["API MANUFACTURE", "ANALYSIS"]);
    expect(reg.byDuns.get("555")?.country).toBeNull();
  });

  it("never carries contact names or e-mail addresses", () => {
    const dump = JSON.stringify([...reg.byDuns.values()]);
    expect(dump).not.toContain("jane");
    expect(dump).not.toContain("John Roe");
    expect(dump).not.toContain("@");
  });

  it("records FDA's country names", () => {
    expect(reg.countryNames.get("JPN")).toBe("Japan");
    expect(reg.countryNames.get("USA")).toBe("United States");
  });

  it("finds a country by company name only when the name is unambiguous", () => {
    expect(countryForFirmName(reg, "ALPS PHARMACEUTICAL IND CO LTD")).toBe("JPN");
    expect(countryForFirmName(reg, "Globex Pharma, Inc")).toBeNull(); // registered in USA and IND
    expect(countryForFirmName(reg, "Unknown Firm")).toBeNull();
  });
});
