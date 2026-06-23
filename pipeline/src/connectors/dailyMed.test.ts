import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterAll, expect, test } from "vitest";
import { CACHE_DIR } from "./cache";
import { dailyMedExcipients, parseInactiveIngredients, splListUrl, splXmlUrl } from "./dailyMed";
import { XMLParser } from "fast-xml-parser";

// Synthetic SPL XML — format-faithful HL7 v3 with one ACTIB (active) ingredient
// carrying a nested <activeMoiety><name>, and two IACT (inactive) ingredients.
// A correct parser returns ONLY the two IACT names — never the active drug name
// nor the moiety name nested inside the active ingredient.
const SPL_XML = `<?xml version="1.0" encoding="UTF-8"?>
<document xmlns="urn:hl7-org:v3">
  <author>
    <assignedEntity>
      <representedOrganization>
        <name>Test Pharma Inc.</name>
      </representedOrganization>
    </assignedEntity>
  </author>
  <component>
    <manufacturedProduct>
      <manufacturedProduct>
        <code code="12345-678" codeSystem="2.16.840.1.113883.6.69"/>
        <ingredient classCode="ACTIB">
          <quantity><numerator unit="mg" value="500"/><denominator unit="1" value="1"/></quantity>
          <ingredientSubstance>
            <code code="ACTIVEUNII" codeSystem="2.16.840.1.113883.4.9"/>
            <name>TESTDRUG HYDROCHLORIDE</name>
            <activeMoiety>
              <activeMoiety>
                <code code="MOIETYUNII" codeSystem="2.16.840.1.113883.4.9"/>
                <name>TESTDRUG</name>
              </activeMoiety>
            </activeMoiety>
          </ingredientSubstance>
        </ingredient>
        <ingredient classCode="IACT">
          <ingredientSubstance>
            <code code="70097M6I30" codeSystem="2.16.840.1.113883.4.9"/>
            <name>MAGNESIUM STEARATE</name>
          </ingredientSubstance>
        </ingredient>
        <ingredient classCode="IACT">
          <ingredientSubstance>
            <code code="68401960MK" codeSystem="2.16.840.1.113883.4.9"/>
            <name>POVIDONE K30</name>
          </ingredientSubstance>
        </ingredient>
        <ingredient classCode="IACT">
          <ingredientSubstance>
            <name>MAGNESIUM STEARATE</name>
          </ingredientSubstance>
        </ingredient>
      </manufacturedProduct>
    </manufacturedProduct>
  </component>
</document>`;

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", removeNSPrefix: true });

test("parseInactiveIngredients extracts ONLY IACT names, excludes active + activeMoiety, dedups", () => {
  const { names, unii } = parseInactiveIngredients(parser.parse(SPL_XML));
  // Two distinct inactive names; the second MAGNESIUM STEARATE is a dup.
  expect(names).toEqual(["MAGNESIUM STEARATE", "POVIDONE K30"]);
  // The active ingredient and its moiety must NOT appear.
  expect(names).not.toContain("TESTDRUG HYDROCHLORIDE");
  expect(names).not.toContain("TESTDRUG");
  // UNII is captured from the IACT ingredientSubstance code.
  expect(unii.get("MAGNESIUM STEARATE")).toBe("70097M6I30");
  expect(unii.get("POVIDONE K30")).toBe("68401960MK");
});

test("parseInactiveIngredients on XML with no IACT ingredients → []", () => {
  const xml = `<document xmlns="urn:hl7-org:v3"><ingredient classCode="ACTIB"><ingredientSubstance><name>X</name></ingredientSubstance></ingredient></document>`;
  const { names } = parseInactiveIngredients(parser.parse(xml));
  expect(names).toEqual([]);
});

test("URL builders match the DailyMed v2 service shape", () => {
  expect(splListUrl("metformin")).toBe(
    "https://dailymed.nlm.nih.gov/dailymed/services/v2/spls.json?drug_name=metformin&pagesize=10",
  );
  expect(splXmlUrl("abc-123")).toBe(
    "https://dailymed.nlm.nih.gov/dailymed/services/v2/spls/abc-123.xml",
  );
});

// --- dailyMedExcipients end-to-end (mocked fetch, isolated cache dir) -------

const ok = (body: string, json = false) =>
  new Response(body, { status: 200, headers: { "content-type": json ? "application/json" : "application/xml" } });
const asFetch = (fn: (url: string) => Promise<Response>) => fn as unknown as typeof fetch;

// cache.ts CACHE_DIR is a module-load-time constant (cwd/data/cache), so it
// cannot be redirected by mocking process.cwd() afterward. Instead, we clean up
// exactly the cache files these mocked-fetch tests create (keyed by the test
// INNs + setid), so the suite leaves the real data/cache untouched.
afterAll(() => {
  for (const f of [
    "dailymed.testdrug.list.json",
    "dailymed.nodrughere.list.json",
    "dailymed.offline_drug.list.json",
    "dailymed.spl.setid_tablet.xml.json",
  ]) {
    rmSync(join(CACHE_DIR, f), { force: true });
  }
});

test("dailyMedExcipients: lists SPLs, fetches XML, returns IACT-only ExcipientRecords with provenance", async () => {
  const listBody = JSON.stringify({
    data: [
      { setid: "SETID-TABLET", title: "TESTDRUG HYDROCHLORIDE TABLET [TEST PHARMA INC.]", spl_version: 1 },
    ],
  });
  const fetchImpl = asFetch(async (url: string) => {
    if (url.includes("/spls.json")) return ok(listBody, true);
    if (url.includes("/spls/SETID-TABLET.xml")) return ok(SPL_XML);
    return new Response("", { status: 404 });
  });

  const recs = await dailyMedExcipients("testdrug", fetchImpl);
  expect(recs).toHaveLength(1);
  const r = recs[0]!;
  expect(r.excipients.map((e) => e.name)).toEqual(["MAGNESIUM STEARATE", "POVIDONE K30"]);
  // Anti-hallucination: every excipient unquantified, no invented amount.
  expect(r.excipients.every((e) => e.amount === null && e.quantified === false)).toBe(true);
  expect(r.manufacturer).toBe("Test Pharma Inc.");
  expect(r.product_ndc).toBe("12345-678");
  expect(r.source_url).toBe(splXmlUrl("SETID-TABLET"));
  expect(r.brand_name).toMatch(/TESTDRUG HYDROCHLORIDE TABLET/);
});

test("dailyMedExcipients: empty SPL list → [] (caller leaves excipients empty)", async () => {
  const fetchImpl = asFetch(async (url: string) => {
    if (url.includes("/spls.json")) return ok(JSON.stringify({ data: [] }), true);
    return new Response("", { status: 404 });
  });
  expect(await dailyMedExcipients("nodrughere", fetchImpl)).toEqual([]);
});

test("dailyMedExcipients: network failure on list → [] (never throws)", async () => {
  const fetchImpl = asFetch(async () => {
    throw new Error("down");
  });
  await expect(dailyMedExcipients("offline_drug", fetchImpl)).resolves.toEqual([]);
});
