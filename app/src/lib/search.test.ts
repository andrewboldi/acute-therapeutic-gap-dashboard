import { describe, expect, it } from "vitest";
import { entry, search } from "./search";

const entries = [
  entry({ kind: "drug", label: "heparin", sub: "", href: "#/drug/heparin", weight: 5 }),
  entry({ kind: "ingredient", label: "heparin sodium", sub: "", href: "#/ingredient/X", weight: 3 }),
  entry({ kind: "drug", label: "enoxaparin", sub: "", href: "#/drug/enoxaparin", weight: 9 }),
  entry({ kind: "condition", label: "Pulmonary embolism", sub: "", href: "#/condition/pe", weight: 1, also: ["PE", "clot in lung"] }),
  entry({ kind: "country", label: "Côte d'Ivoire", sub: "", href: "#/country/CIV", weight: 1 }),
];

describe("search", () => {
  it("ranks exact, then prefix, then word-start, then substring", () => {
    const ranked = [
      entry({ kind: "drug", label: "xheparinx", sub: "", href: "", weight: 9 }),
      entry({ kind: "drug", label: "low molecular weight heparin", sub: "", href: "", weight: 9 }),
      ...entries,
    ];
    expect(search(ranked, "heparin").map((e) => e.label)).toEqual([
      "heparin",
      "heparin sodium",
      "low molecular weight heparin",
      "xheparinx",
    ]);
  });
  it("matches every word, in any order, including aliases", () => {
    expect(search(entries, "lung clot").map((e) => e.label)).toEqual(["Pulmonary embolism"]);
    expect(search(entries, "embolism pulmonary").map((e) => e.href)).toEqual(["#/condition/pe"]);
  });
  it("ignores accents, case and punctuation", () => {
    expect(search(entries, "COTE D IVOIRE").map((e) => e.href)).toEqual(["#/country/CIV"]);
  });
  it("returns nothing for an empty query", () => {
    expect(search(entries, "  ")).toEqual([]);
  });
});
