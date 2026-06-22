import { expect, test } from "vitest";
import { computeR, gapClass } from "./gap";

test("head-to-head R and NEGLIGIBLE class", () => {
  const g = computeR({
    E_gen: 0.27,
    E_front: 0.3,
    evidence_quality: "head_to_head",
    endpoint: "RRR mortality",
  });
  expect(g.efficacy_retention).toBeCloseTo(0.9, 2);
  expect(g.gap_class).toBe("NEGLIGIBLE");
});

test("frontier == generic → R=1, NEGLIGIBLE (anaphylaxis shape)", () => {
  const g = computeR({ E_gen: 1, E_front: 1, evidence_quality: "head_to_head", endpoint: "survival" });
  expect(g.efficacy_retention).toBe(1);
  expect(g.gap_class).toBe("NEGLIGIBLE");
});

test("network-meta substantial gap", () => {
  const g = computeR({
    E_gen: 0.2,
    E_front: 0.5,
    evidence_quality: "network_meta",
    endpoint: "ORR",
  });
  expect(g.gap_class).toBe("SUBSTANTIAL");
  expect(Array.isArray(g.efficacy_retention)).toBe(true);
});

test("indirect renders a range, never a point (A6.3)", () => {
  const g = computeR({
    E_gen: 0.4,
    E_front: 0.6,
    evidence_quality: "indirect_cross_trial",
    endpoint: "PFS",
  });
  expect(Array.isArray(g.efficacy_retention)).toBe(true);
  const [lo, hi] = g.efficacy_retention as [number, number];
  expect(hi - lo).toBeCloseTo(0.4, 5); // ±0.20 widening
});

test("head-to-head with CIs yields a ratio interval", () => {
  const g = computeR({
    E_gen: 0.27,
    E_front: 0.3,
    ci_gen: [0.2, 0.34],
    ci_front: [0.24, 0.36],
    evidence_quality: "head_to_head",
    endpoint: "RRR",
  });
  expect(g.uncertainty).toBeDefined();
  expect(g.uncertainty![0]).toBeGreaterThanOrEqual(0);
  expect(g.uncertainty![1]).toBeGreaterThan(g.uncertainty![0]);
});

test("gap_class boundaries", () => {
  expect(gapClass(0.9)).toBe("NEGLIGIBLE");
  expect(gapClass(0.89)).toBe("MODERATE");
  expect(gapClass(0.7)).toBe("MODERATE");
  expect(gapClass(0.69)).toBe("SUBSTANTIAL");
  expect(gapClass(0.4)).toBe("SUBSTANTIAL");
  expect(gapClass(0.39)).toBe("TRANSFORMATIVE");
});

test("transformative when generic retains almost nothing", () => {
  const g = computeR({ E_gen: 0.1, E_front: 0.9, evidence_quality: "head_to_head", endpoint: "OS" });
  expect(g.gap_class).toBe("TRANSFORMATIVE");
});
