import { expect, test } from "vitest";
import { isUnverifiable } from "./cache";
import { obDate, parseOrangeBook, tCliff } from "./orangeBook";

// Synthetic Orange Book fixtures (test doubles — format-faithful, not real data).
const products = [
  "Ingredient~DF;Route~Trade_Name~Applicant~Strength~Appl_Type~Appl_No~Product_No~TE~Approval~RLD~RS~Type~Applicant_Full",
  "TESTDRUG~TABLET;ORAL~TESTBRAND~APP~5MG~N~123456~001~AB~Jan 1, 2010~Yes~Yes~RX~Applicant Inc",
].join("\n");

const patents = [
  "Appl_Type~Appl_No~Product_No~Patent_No~Patent_Expire_Date_Text~Drug_Substance~Drug_Product~Patent_Use_Code~Delist~Submission",
  "N~123456~001~7000001~Jan 1, 2027~Y~N~U-1~N~Jan 1, 2015",
  "N~123456~001~7000002~Dec 31, 2031~N~Y~~N~Jan 1, 2016",
  "N~123456~001~7000003~Jun 15, 2029~Y~N~U-2~N~Jan 1, 2017",
].join("\n");

const exclusivity = [
  "Appl_Type~Appl_No~Product_No~Exclusivity_Code~Exclusivity_Date",
  "N~123456~001~NCE~Jan 1, 2025",
].join("\n");

test("obDate parses Orange Book date text to ISO", () => {
  expect(obDate("Jun 6, 2025")).toBe("2025-06-06");
  expect(obDate("Dec 31, 2031")).toBe("2031-12-31");
  expect(obDate("garbage")).toBeNull();
});

test("t_cliff is the MAX expiry over all blockers (thicket: last blocker governs)", () => {
  const data = parseOrangeBook(products, patents, exclusivity);
  const r = tCliff(data, "testdrug");
  expect(isUnverifiable(r)).toBe(false);
  if (!isUnverifiable(r)) {
    expect(r.date).toBe("2031-12-31"); // not the earliest (2025) — the latest
    expect(r.blockers).toHaveLength(4); // 3 patents + 1 exclusivity
  }
});

test("unknown ingredient → UNVERIFIABLE (never guessed)", () => {
  const data = parseOrangeBook(products, patents, exclusivity);
  expect(isUnverifiable(tCliff(data, "nonexistent"))).toBe(true);
});

test("blockers include both patents and the exclusivity", () => {
  const data = parseOrangeBook(products, patents, exclusivity);
  const r = tCliff(data, "TESTDRUG");
  if (!isUnverifiable(r)) {
    expect(r.blockers.filter((b) => b.type === "patent")).toHaveLength(3);
    expect(r.blockers.filter((b) => b.type === "exclusivity")).toHaveLength(1);
  }
});
