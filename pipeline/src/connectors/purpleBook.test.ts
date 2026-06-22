import { expect, test } from "vitest";
import { isUnverifiable } from "./cache";
import { biologicStatus, parsePurpleBook, pbDate } from "./purpleBook";

const csv = [
  "Applicant,Proprietary Name,Proper Name,BLA Type,Marketing Status,Ref. Product Proper Name,Exclusivity Expiration Date",
  "RefCo,Neupogen,filgrastim,351(a),Marketed,,6/2/2020",
  "BioA,Zarxio,filgrastim-sndz,351(k),Marketed,filgrastim,",
  "BioB,Nivestym,filgrastim-aafi,351(k),Marketed,filgrastim,",
  "BioC,Releuko,filgrastim-ayow,351(k),Discontinued,filgrastim,",
].join("\n");

test("pbDate handles M/D/YYYY and Mon D, YYYY", () => {
  expect(pbDate("6/2/2020")).toBe("2020-06-02");
  expect(pbDate("Jun 2, 2020")).toBe("2020-06-02");
  expect(pbDate("")).toBeNull();
});

test("counts only MARKETED biosimilars of the reference product", () => {
  const data = parsePurpleBook(csv);
  const r = biologicStatus(data, "filgrastim");
  expect(isUnverifiable(r)).toBe(false);
  if (!isUnverifiable(r)) {
    expect(r.ref_product).toBe("filgrastim");
    expect(r.biosimilars_marketed).toBe(2); // Zarxio + Nivestym; Releuko discontinued excluded
    expect(r.exclusivity_expiry).toBe("2020-06-02");
  }
});

test("does not collide 'Proper Name' with 'Ref. Product Proper Name'", () => {
  const data = parsePurpleBook(csv);
  // The reference row's proper_name is the bare ingredient, not a biosimilar.
  expect(data.rows[0]!.proper_name).toBe("filgrastim");
  expect(data.rows[1]!.ref_product_proper).toBe("filgrastim");
});

test("unknown biologic → UNVERIFIABLE", () => {
  const data = parsePurpleBook(csv);
  expect(isUnverifiable(biologicStatus(data, "nonexistent-mab"))).toBe(true);
});
