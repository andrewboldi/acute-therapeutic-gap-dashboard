import { describe, expect, it } from "vitest";
import { parseSpl } from "./spl";

// Trimmed from a real DailyMed SPL (Idamycin PFS, setid 0a5a6d93-…): same
// element nesting, ids and codes; prose sections removed, one establishment
// with a leading-zero D-U-N-S and an API site added to cover both operations.
const SPL = `<?xml version="1.0" encoding="UTF-8"?>
<document xmlns="urn:hl7-org:v3">
  <id root="d504ef4f-8fe8-447e-8fb3-30846fb2e486"/>
  <code code="34391-3" codeSystem="2.16.840.1.113883.6.1" displayName="HUMAN PRESCRIPTION DRUG LABEL"/>
  <title>These highlights do not include <content>all</content> the information</title>
  <effectiveTime value="20260415"/>
  <setId root="0a5a6d93-cc1e-4d7f-8da1-446c134503b3"/>
  <versionNumber value="27"/>
  <author>
    <time/>
    <assignedEntity>
      <representedOrganization>
        <id extension="134489525" root="1.3.6.1.4.1.519.1"/>
        <name>Pfizer Laboratories Div Pfizer Inc</name>
        <assignedEntity>
          <assignedOrganization>
            <assignedEntity>
              <assignedOrganization>
                <id extension="676190889" root="1.3.6.1.4.1.519.1"/>
                <name>Zydus Hospira Oncology Private Limited</name>
              </assignedOrganization>
              <performance>
                <actDefinition>
                  <code code="C25391" codeSystem="2.16.840.1.113883.3.26.1.1" displayName="ANALYSIS"/>
                  <product><manufacturedProduct classCode="MANU"><manufacturedMaterialKind><code code="0013-2576" codeSystem="2.16.840.1.113883.6.69"/></manufacturedMaterialKind></manufacturedProduct></product>
                </actDefinition>
              </performance>
              <performance>
                <actDefinition>
                  <code code="C43360" codeSystem="2.16.840.1.113883.3.26.1.1" displayName="MANUFACTURE"/>
                  <product><manufacturedProduct classCode="MANU"><manufacturedMaterialKind><code code="0013-2576" codeSystem="2.16.840.1.113883.6.69"/></manufacturedMaterialKind></manufacturedProduct></product>
                </actDefinition>
              </performance>
            </assignedEntity>
            <assignedEntity>
              <assignedOrganization>
                <id extension="000123456" root="1.3.6.1.4.1.519.1"/>
                <name>Example API Works S.p.A.</name>
              </assignedOrganization>
              <performance>
                <actDefinition>
                  <code code="C82401" codeSystem="2.16.840.1.113883.3.26.1.1" displayName="API MANUFACTURE"/>
                </actDefinition>
              </performance>
            </assignedEntity>
          </assignedOrganization>
        </assignedEntity>
      </representedOrganization>
    </assignedEntity>
  </author>
  <component>
    <structuredBody>
      <component>
        <section>
          <code code="48780-1" codeSystem="2.16.840.1.113883.6.1" displayName="SPL PRODUCT DATA ELEMENTS SECTION"/>
          <text><paragraph>Idamycin PFS</paragraph></text>
          <subject>
            <manufacturedProduct>
              <manufacturedProduct>
                <code code="0013-2576" codeSystem="2.16.840.1.113883.6.69"/>
                <name>Idamycin PFS</name>
                <formCode code="C42986" codeSystem="2.16.840.1.113883.3.26.1.1" displayName="SOLUTION"/>
                <ingredient classCode="ACTIB">
                  <quantity><numerator unit="mg" value="1"/><denominator unit="mL" value="1"/></quantity>
                  <ingredientSubstance>
                    <code code="5VV3MDU5IE" codeSystem="2.16.840.1.113883.4.9"/>
                    <name>IDARUBICIN HYDROCHLORIDE</name>
                    <activeMoiety><activeMoiety>
                      <code code="ZRP63D75JW" codeSystem="2.16.840.1.113883.4.9"/>
                      <name>IDARUBICIN</name>
                    </activeMoiety></activeMoiety>
                  </ingredientSubstance>
                </ingredient>
                <ingredient classCode="IACT">
                  <ingredientSubstance>
                    <code code="PDC6A3C0OX" codeSystem="2.16.840.1.113883.4.9"/>
                    <name>GLYCERIN</name>
                  </ingredientSubstance>
                </ingredient>
                <ingredient classCode="IACT">
                  <ingredientSubstance>
                    <code code="059QF0KO0R" codeSystem="2.16.840.1.113883.4.9"/>
                    <name>WATER</name>
                  </ingredientSubstance>
                </ingredient>
              </manufacturedProduct>
            </manufacturedProduct>
          </subject>
        </section>
      </component>
    </structuredBody>
  </component>
</document>`;

describe("parseSpl", () => {
  const rec = parseSpl(SPL)!;

  it("reads the label identity", () => {
    expect(rec.setid).toBe("0a5a6d93-cc1e-4d7f-8da1-446c134503b3");
    expect(rec.version).toBe(27);
    expect(rec.effective).toBe("20260415");
    expect(rec.docType).toBe("HUMAN PRESCRIPTION DRUG LABEL");
    expect(rec.labeler).toEqual({ name: "Pfizer Laboratories Div Pfizer Inc", duns: "134489525" });
  });

  it("collects each establishment once with all its operations, D-U-N-S without leading zeros", () => {
    const byDuns = Object.fromEntries(rec.establishments.map((e) => [e.duns, e]));
    expect(Object.keys(byDuns).sort()).toEqual(["123456", "676190889"]);
    expect(byDuns["676190889"]!.operations).toEqual(["ANALYSIS", "MANUFACTURE"]);
    expect(byDuns["123456"]!.operations).toEqual(["API MANUFACTURE"]);
    expect(byDuns["123456"]!.name).toBe("Example API Works S.p.A.");
  });

  it("does not treat the labeler or registrant as an establishment", () => {
    expect(rec.establishments.some((e) => e.duns === "134489525")).toBe(false);
  });

  it("reads active (with moiety) and inactive ingredients with UNII codes", () => {
    expect(rec.products).toHaveLength(1);
    const p = rec.products[0]!;
    expect(p.ndc).toBe("0013-2576");
    expect(p.form).toBe("SOLUTION");
    expect(p.actives).toEqual([
      { name: "IDARUBICIN HYDROCHLORIDE", unii: "5VV3MDU5IE", moiety: "IDARUBICIN", moietyUnii: "ZRP63D75JW" },
    ]);
    expect(p.inactives).toEqual([
      { name: "GLYCERIN", unii: "PDC6A3C0OX" },
      { name: "WATER", unii: "059QF0KO0R" },
    ]);
  });

  it("returns null for non-SPL input instead of throwing", () => {
    expect(parseSpl("<html>not a label</html>")).toBeNull();
    expect(parseSpl("")).toBeNull();
  });
});
