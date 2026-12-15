import { describe, expect, it } from "vitest";
import { isCitationOnly, parsePubchemMfg, patentRefs, sameStatement, sourceStatements } from "./howMade";

// Shape of a real PUG-View response (compound 5816, epinephrine), trimmed.
const PUG = {
  Record: {
    RecordType: "CID",
    RecordNumber: 5816,
    Section: [
      {
        TOCHeading: "Use and Manufacturing",
        Section: [
          {
            TOCHeading: "Methods of Manufacturing",
            Information: [
              {
                ReferenceNumber: 31,
                Value: {
                  StringWithMarkup: [
                    {
                      String:
                        "Reaction of pyrocatechol with chloroacetyl chloride, followed by reaction with methylamine, catalytic redn, and separation of racemic mixt with d-tartaric acid.",
                    },
                  ],
                },
              },
              { ReferenceNumber: 32, Value: { StringWithMarkup: [{ String: "Preparation: J. Stolz, US 1234567 (1904 to Hoechst)." }] } },
              { ReferenceNumber: 31, Value: { StringWithMarkup: [{ String: "Reaction of pyrocatechol with chloroacetyl chloride, followed by reaction with methylamine, catalytic redn, and separation of racemic mixt with d-tartaric acid." }] } },
            ],
          },
        ],
      },
    ],
    Reference: [
      { ReferenceNumber: 31, SourceName: "Hazardous Substances Data Bank (HSDB)", URL: "https://pubchem.ncbi.nlm.nih.gov/source/hsdb/3070" },
      { ReferenceNumber: 32, SourceName: "Merck Index" },
    ],
  },
};

describe("parsePubchemMfg", () => {
  const notes = parsePubchemMfg(PUG);
  it("keeps each note once, verbatim, with its source", () => {
    expect(notes).toHaveLength(2);
    expect(notes[0]).toEqual({
      text: "Reaction of pyrocatechol with chloroacetyl chloride, followed by reaction with methylamine, catalytic redn, and separation of racemic mixt with d-tartaric acid.",
      source: "Hazardous Substances Data Bank (HSDB)",
      url: "https://pubchem.ncbi.nlm.nih.gov/source/hsdb/3070",
    });
    expect(notes[1]!.source).toBe("Merck Index");
    expect(notes[1]!.url).toBeNull();
  });
  it("returns [] for a not-found response", () => {
    expect(parsePubchemMfg({ Fault: { Code: "PUGVIEW.NotFound" } })).toEqual([]);
    expect(parsePubchemMfg(null)).toEqual([]);
  });
});

describe("patentRefs / isCitationOnly", () => {
  it("pulls patent numbers in both short and spelled-out styles", () => {
    expect(patentRefs("Preparation: Muller et al., US 3007923 (1961); Arth et al., DE 1113690 (1961 to Merck & Co.)").map((p) => p.number)).toEqual([
      "US3007923",
      "DE1113690",
    ]);
    expect(
      patentRefs("S. Guile et al., World Intellectual Property Organization patent 0034283; D. Hardern et al., United States of America patent 6525060").map((p) => p.number),
    ).toEqual(["WO0034283", "US6525060"]);
    expect(patentRefs("US 3007923")[0]!.url).toBe("https://patents.google.com/patent/US3007923");
  });
  it("tells a bare citation from a process description", () => {
    expect(isCitationOnly("Preparation: M. Sunagawa et al., EP 126587; M. Sunagawa, US 4943569 (1984, 1990 both to Sumitomo)")).toBe(true);
    expect(isCitationOnly("By acylation of 6-aminopenicillanic acid with D-(-)-2-(p-hydroxyphenyl)glycine.")).toBe(false);
  });
});

describe("sourceStatements", () => {
  it("finds the production-system sentence in a label description", () => {
    const d =
      "11 DESCRIPTION Insulin glargine is a long-acting human insulin analog produced by recombinant DNA technology utilizing a non-pathogenic laboratory strain of Escherichia coli (K12) as the production organism. Insulin glargine differs from human insulin in that the amino acid asparagine at position A21 is replaced by glycine.";
    expect(sourceStatements(d)).toEqual([
      "Insulin glargine is a long-acting human insulin analog produced by recombinant DNA technology utilizing a non-pathogenic laboratory strain of Escherichia coli (K12) as the production organism.",
    ]);
  });
  it("drops a structure-figure caption run into the sentence, keeping the rest verbatim", () => {
    const d =
      "DESCRIPTION Structure of heparin sodium (representative subunits): Heparin Sodium Injection, USP is a sterile solution of heparin sodium derived from porcine intestinal mucosa, standardized for anticoagulant activity.";
    expect(sourceStatements(d)).toEqual([
      "Heparin Sodium Injection, USP is a sterile solution of heparin sodium derived from porcine intestinal mucosa, standardized for anticoagulant activity.",
    ]);
  });
  it("returns nothing for a purely chemical description", () => {
    expect(sourceStatements("DESCRIPTION Rivaroxaban has the molecular formula C19H18ClN3O5S and a molecular weight of 435.89.")).toEqual([]);
  });
});

describe("sameStatement", () => {
  it("treats sentences differing only in case, punctuation or a plural s as the same", () => {
    expect(
      sameStatement(
        "Piperacillin and Tazobactam for Injection, USP is an injectable antibacterial combination product consisting of",
        "Piperacillin and tazobactam for injection, USP is an injectable antibacterial combination products consisting of",
      ),
    ).toBe(true);
  });
  it("keeps sentences that say different things", () => {
    expect(sameStatement("derived from porcine intestinal mucosa", "derived from bovine lung tissue")).toBe(false);
  });
});
