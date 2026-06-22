import { expect, test } from "vitest";
import { formatR, gapClassColor, gapColor } from "./gapColor";

test("gapColor maps retention to the diverging scale", () => {
  expect(gapColor(0.95)).toBe("var(--gap-low)");
  expect(gapColor(0.5)).toBe("var(--gap-mid)");
  expect(gapColor(0.1)).toBe("var(--gap-high)");
  expect(gapColor(null)).toBe("var(--line)");
});

test("gapColor uses the range midpoint", () => {
  expect(gapColor([0.85, 0.95])).toBe("var(--gap-low)"); // mid 0.90
});

test("formatR renders a point or a range", () => {
  expect(formatR(0.9)).toBe("0.90");
  expect(formatR([0.4, 0.6])).toBe("0.40–0.60");
  expect(formatR(null)).toBe("—");
});

test("gapClassColor covers the extremes", () => {
  expect(gapClassColor("NEGLIGIBLE")).toBe("var(--gap-low)");
  expect(gapClassColor("TRANSFORMATIVE")).toBe("var(--gap-high)");
});
