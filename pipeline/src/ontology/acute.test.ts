import { expect, test } from "vitest";
import { ACUTE_NODES, EXCLUDED, assertInScope } from "./acute";

test("every acute node passes the in-scope criteria", () => {
  for (const n of ACUTE_NODES) {
    expect(() => assertInScope(n)).not.toThrow();
  }
});

test("every node has at least one stratum (Axiom 5: stratify before comparing)", () => {
  for (const n of ACUTE_NODES) {
    expect(n.strata.length).toBeGreaterThan(0);
  }
});

test("node ids are unique", () => {
  const ids = ACUTE_NODES.map((n) => n.id);
  expect(new Set(ids).size).toBe(ids.length);
});

test("excluded set names early T2DM with a lifestyle reason (Decision D2)", () => {
  const t2dm = EXCLUDED.find((e) => e.id === "early-type-2-diabetes");
  expect(t2dm).toBeDefined();
  expect(t2dm!.reason.toLowerCase()).toMatch(/fasting|diet|lifestyle|behavioral/);
});

test("assertInScope throws when a criterion is false", () => {
  const bad = { ...ACUTE_NODES[0]!, inclusion: { ...ACUTE_NODES[0]!.inclusion, not_lifestyle_substitutable: false } };
  expect(() => assertInScope(bad)).toThrow(/lifestyle/);
});

test("sepsis carries both non-MDR and MDR strata", () => {
  const sepsis = ACUTE_NODES.find((n) => n.id === "sepsis-septic-shock");
  expect(sepsis!.strata.length).toBe(2);
  expect(sepsis!.strata.some((s) => /MDR/.test(s.biomarker ?? ""))).toBe(true);
});

test("burden DALYs start null and flagged unverified (no fabrication)", () => {
  for (const n of ACUTE_NODES) {
    expect(n.burden.dalys).toBeNull();
    expect(n.burden.unverified).toBe(true);
  }
});
