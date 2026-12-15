import { describe, expect, it } from "vitest";
import { type NdcProduct, selectLabels } from "./select";

const p = (over: Partial<NdcProduct>): NdcProduct => ({
  product_ndc: "0000-0000",
  generic_name: "Heparin Sodium",
  brand_name: null,
  labeler_name: "Maker A",
  active_ingredients: [{ name: "HEPARIN SODIUM" }],
  application_number: "ANDA000001",
  marketing_category: "ANDA",
  marketing_start_date: "20100101",
  dosage_form: "INJECTION, SOLUTION",
  route: ["INTRAVENOUS"],
  product_type: "HUMAN PRESCRIPTION DRUG",
  finished: true,
  spl_set_id: "set-a",
  original_packager: true,
  ...over,
});

describe("selectLabels", () => {
  it("reads one label per application, from the original packager", () => {
    const s = selectLabels(
      [
        p({ spl_set_id: "repack-1", labeler_name: "Repack Co", original_packager: false, marketing_start_date: "20050101" }),
        p({ spl_set_id: "maker-a", marketing_start_date: "20100101" }),
        p({ spl_set_id: "maker-a-2", marketing_start_date: "20150101" }),
        p({ application_number: "NDA000002", spl_set_id: "maker-b", labeler_name: "Maker B" }),
      ],
      { target: "heparin", cap: 10 },
    );
    expect(s.setids.sort()).toEqual(["maker-a", "maker-b"]);
    expect(s.applications).toBe(2);
    expect(s.matchedProducts).toBe(4);
  });

  it("skips combination products and products of other drugs", () => {
    const s = selectLabels(
      [
        p({ spl_set_id: "hep" }),
        p({ application_number: "ANDA9", spl_set_id: "combo", active_ingredients: [{ name: "HEPARIN SODIUM" }, { name: "DEXTROSE" }] }),
        p({ application_number: "ANDA8", spl_set_id: "other", active_ingredients: [{ name: "ENOXAPARIN SODIUM" }] }),
      ],
      { target: "heparin", cap: 10 },
    );
    expect(s.setids).toEqual(["hep"]);
  });

  it("groups non-application products by company and drops companies that only repackage", () => {
    const s = selectLabels(
      [
        p({ application_number: null, marketing_category: "OTC MONOGRAPH DRUG", spl_set_id: "otc-1", labeler_name: "Maker C" }),
        p({ application_number: "M013", spl_set_id: "otc-2", labeler_name: "Maker C, Inc." }),
        p({ application_number: null, spl_set_id: "rp", labeler_name: "Only Repacks", original_packager: false }),
      ],
      { target: "heparin", cap: 10 },
    );
    expect(s.setids).toEqual(["otc-1"]);
    expect(s.applications).toBe(0);
  });

  it("puts approved applications first when capped", () => {
    const s = selectLabels(
      [
        p({ application_number: null, spl_set_id: "otc", labeler_name: "X" }),
        p({ application_number: "NDA1", spl_set_id: "nda" }),
      ],
      { target: "heparin", cap: 1 },
    );
    expect(s.setids).toEqual(["nda"]);
  });

  it("honours a required dosage form", () => {
    const s = selectLabels(
      [
        p({ spl_set_id: "inj" }),
        p({ application_number: "ANDA2", dosage_form: "TABLET", spl_set_id: "tab" }),
      ],
      { target: "heparin", form: "INJECTION", cap: 10 },
    );
    expect(s.setids).toEqual(["inj"]);
  });

  it("never selects unfinished products", () => {
    expect(selectLabels([p({ finished: false })], { target: "heparin", cap: 5 }).setids).toEqual([]);
  });

  it("matches a product with no listed actives (a kit) by its generic name", () => {
    const s = selectLabels(
      [p({ generic_name: "tenecteplase", active_ingredients: [], application_number: "BLA103909", spl_set_id: "tnk" })],
      { target: "tenecteplase", cap: 10 },
    );
    expect(s.setids).toEqual(["tnk"]);
    expect(s.mode).toBe("exact");
  });

  it("falls back to combination products only when the drug is never sold alone", () => {
    const combo = p({
      generic_name: "piperacillin and tazobactam",
      active_ingredients: [{ name: "PIPERACILLIN SODIUM" }, { name: "TAZOBACTAM SODIUM" }],
      spl_set_id: "zosyn",
    });
    const s = selectLabels([combo], { target: "piperacillin", cap: 10 });
    expect(s.setids).toEqual(["zosyn"]);
    expect(s.mode).toBe("combination");

    const alone = p({ generic_name: "heparin", spl_set_id: "hep" });
    const mixed = p({ active_ingredients: [{ name: "HEPARIN SODIUM" }, { name: "DEXTROSE" }], spl_set_id: "hep-dex" });
    const s2 = selectLabels([alone, mixed], { target: "heparin", cap: 10 });
    expect(s2.setids).toEqual(["hep"]);
    expect(s2.mode).toBe("exact");
  });

  it("splits a kit's generic name into its drugs", () => {
    const trikafta = p({
      generic_name: "Elexacaftor, Tezacaftor, and Ivacaftor",
      active_ingredients: [],
      application_number: "NDA212273",
      spl_set_id: "trikafta",
    });
    const s = selectLabels([trikafta], { target: "elexacaftor", cap: 10 });
    expect(s.setids).toEqual(["trikafta"]);
    expect(s.mode).toBe("combination");
    expect(selectLabels([trikafta], { target: "elexacaftor tezacaftor ivacaftor", cap: 10 }).mode).toBe("exact");
  });
});

