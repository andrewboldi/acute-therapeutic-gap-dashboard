import { describe, expect, it } from "vitest";
import { barSegments } from "./bars";
import type { Place } from "./chain";

const place = (iso: string | null, n: number): Place => ({
  iso,
  firms: Array.from({ length: n }, (_, i) => ({ name: `${iso ?? "x"}-${i}`, basis: "registered" as const })),
});

describe("barSegments", () => {
  it("orders by region (US, India, China, Europe, elsewhere), then size, unknown last", () => {
    const s = barSegments([place("ITA", 5), place(null, 9), place("CHN", 2), place("USA", 1), place("JPN", 4), place("DEU", 6)]);
    expect(s.map((x) => x.key)).toEqual(["USA", "CHN", "DEU", "ITA", "JPN", "unknown"]);
  });

  it("merges countries beyond the limit into one segment per region", () => {
    const s = barSegments([place("IND", 9), place("CHN", 8), place("ITA", 3), place("ESP", 2), place("DEU", 1), place("JPN", 1)], 2);
    expect(s.map((x) => [x.key, x.firms.length, x.countries])).toEqual([
      ["IND", 9, 1],
      ["CHN", 8, 1],
      ["rest:Europe", 6, 3],
      ["rest:Other", 1, 1],
    ]);
    expect(s[2]!.members).toEqual(["ITA", "ESP", "DEU"]);
  });

  it("keeps every country when under the limit", () => {
    expect(barSegments([place("USA", 1), place("IND", 1)], 5)).toHaveLength(2);
  });

  it("returns nothing for no places", () => {
    expect(barSegments([])).toEqual([]);
  });
});
