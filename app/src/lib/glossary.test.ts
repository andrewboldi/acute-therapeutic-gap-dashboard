import { expect, test } from "vitest";
import { glossSegments, lookup } from "./glossary";

test("lookup is case-insensitive and returns definitions", () => {
  expect(lookup("ANDA")).toMatch(/Abbreviated New Drug/);
  expect(lookup("anda")).toMatch(/Abbreviated New Drug/);
  expect(lookup("biosimilar")).toMatch(/biologic/);
  expect(lookup("DALY")).toBeDefined();
  expect(lookup("DALYs")).toBeDefined();
  expect(lookup("nonexistent-xyz")).toBeUndefined();
});

test("glossSegments wraps known acronyms at word boundaries", () => {
  const segs = glossSegments("median OS improved (HR 0.8)");
  const terms = segs.flatMap((s) => (typeof s === "object" ? [s.term] : []));
  expect(terms).toContain("OS");
  expect(terms).toContain("HR");
});

test("glossSegments does NOT match an acronym inside a word", () => {
  // "OS" must not match inside "dose"; lowercase shouldn't match the uppercase key.
  const segs = glossSegments("the dose was high");
  expect(segs.every((s) => typeof s === "string")).toBe(true);
});

test("glossSegments matches multiword phrases", () => {
  const segs = glossSegments("estimated via network meta-analysis here");
  const terms = segs.flatMap((s) => (typeof s === "object" ? [s.term] : []));
  expect(terms).toContain("network meta-analysis");
});
