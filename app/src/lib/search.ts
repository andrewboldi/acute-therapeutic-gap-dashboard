export type HitKind = "condition" | "drug" | "ingredient" | "country";

export interface SearchEntry {
  kind: HitKind;
  label: string;
  sub: string;
  href: string;
  /** lowercase text matched against */
  text: string;
  /** larger = more prominent when scores tie */
  weight: number;
}

export const KIND_LABEL: Record<HitKind, string> = {
  condition: "Condition",
  drug: "Drug",
  ingredient: "Ingredient",
  country: "Country",
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export function entry(e: Omit<SearchEntry, "text"> & { also?: string[] }): SearchEntry {
  const { also = [], ...rest } = e;
  return { ...rest, text: norm([e.label, ...also].join(" ")) };
}

/**
 * Rank: whole-label match, then label prefix, then a word starting with the
 * query, then anywhere. Every query word must appear.
 */
export function search(entries: SearchEntry[], query: string, limit = 12): SearchEntry[] {
  const q = norm(query);
  if (!q) return [];
  const words = q.split(" ");
  const scored: { e: SearchEntry; s: number }[] = [];
  for (const e of entries) {
    if (!words.every((w) => e.text.includes(w))) continue;
    const label = norm(e.label);
    let s = 0;
    if (label === q) s = 4;
    else if (label.startsWith(q)) s = 3;
    else if (` ${e.text}`.includes(` ${words[0]}`)) s = 2;
    else s = 1;
    scored.push({ e, s });
  }
  scored.sort((a, b) => b.s - a.s || b.e.weight - a.e.weight || a.e.label.localeCompare(b.e.label));
  return scored.slice(0, limit).map((x) => x.e);
}
