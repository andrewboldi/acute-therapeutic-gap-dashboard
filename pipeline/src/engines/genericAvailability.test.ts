import { expect, test } from "vitest";
import { UNVERIFIABLE } from "../connectors/cache";
import { type DrugFacts, type GOpts, G } from "./genericAvailability";

function drug(over: Partial<DrugFacts>): DrugFacts {
  return {
    inn: "x",
    modality: "small_molecule",
    tCliff: "2005-01-01",
    nGen: 1,
    shortage: false,
    ...over,
  };
}
const opts: GOpts = { treatBiosimilarsAsGeneric: true, now: new Date("2026-06-22") };

// README §4 — the three failure modes a naive "is it old?" check accepts:

test("(i) rejects expired-patent-but-no-generic-launched", () => {
  const r = G(drug({ tCliff: "2010-01-01", nGen: 0, shortage: false }), opts);
  expect(r.available).toBe(false);
  expect(r.terms.hasMarketed).toBe(false);
});

test("(ii) rejects generic-approved-but-in-shortage", () => {
  const r = G(drug({ tCliff: "2010-01-01", nGen: 3, shortage: true }), opts);
  expect(r.available).toBe(false);
  expect(r.terms.notShortage).toBe(false);
});

test("(iii) rejects still-on-patent (no generic yet, cliff in future)", () => {
  const r = G(drug({ tCliff: "2031-01-01", nGen: 0, shortage: false }), opts);
  expect(r.available).toBe(false);
  expect(r.terms.tCliffPassed).toBe(false); // 2026 < 2031
  expect(r.terms.hasMarketed).toBe(false);
});

test("accepts old, marketed, non-shortage generic", () => {
  const r = G(drug({ tCliff: "2005-01-01", nGen: 8, shortage: false }), opts);
  expect(r.available).toBe(true);
  expect(r.cell_state).toBe("verified");
});

test("marketed generics entail cliff-passed even if t_cliff date is unverifiable", () => {
  // openFDA shows 42 marketed naloxone generics but Orange Book lookup missed →
  // availability is still TRUE (the generics prove the cliff fell).
  const r = G(drug({ tCliff: UNVERIFIABLE, nGen: 42, shortage: false }), opts);
  expect(r.available).toBe(true);
  expect(r.terms.tCliffPassed).toBe(true);
  expect(r.cell_state).toBe("verified");
});

test("biosimilar-only biologic: fails strict, passes when toggle on", () => {
  const bio = drug({
    modality: "biologic",
    exclusivityExpiry: "2020-01-01",
    biosimilarsMarketed: 2,
    shortage: false,
  });
  expect(G(bio, { ...opts, treatBiosimilarsAsGeneric: false }).available).toBe(false);
  expect(G(bio, { ...opts, treatBiosimilarsAsGeneric: true }).available).toBe(true);
});

test("multi-source off-patent biologic (e.g. regular insulin) is generic-available", () => {
  const insulin = drug({
    modality: "biologic",
    multiSource: true,
    biosimilarsMarketed: 0,
    shortage: false,
  });
  // Available even with the biosimilar toggle OFF — multiple independent makers.
  expect(G(insulin, { ...opts, treatBiosimilarsAsGeneric: false }).available).toBe(true);
  // ...and a multi-source biologic in shortage still fails availability.
  expect(
    G(drug({ modality: "biologic", multiSource: true, shortage: true }), {
      ...opts,
      treatBiosimilarsAsGeneric: false,
    }).available,
  ).toBe(false);
});

test("unverifiable marketed-count → available null, cell unverifiable", () => {
  // The gating fact is the marketed-generic count. If openFDA can't be reached
  // to count generics, availability is genuinely undeterminable (never guessed).
  const r = G(drug({ nGen: UNVERIFIABLE, tCliff: UNVERIFIABLE }), opts);
  expect(r.available).toBeNull();
  expect(r.cell_state).toBe("unverifiable");
  expect(r.terms.hasMarketed).toBeNull();
});

test("status block reflects modality (ANDA count for small molecule)", () => {
  const r = G(drug({ nGen: 8 }), opts);
  expect(r.status.n_anda_marketed).toBe(8);
  expect(r.status.biosimilars_marketed).toBeNull();
  expect(r.status.generic_available).toBe(true);
});
