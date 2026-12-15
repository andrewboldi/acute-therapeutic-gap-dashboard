import type { StartingMaterial } from "@acute/shared";

export interface MaterialGroup {
  quote: string;
  source: string;
  url: string;
  items: StartingMaterial[];
}

const at = (quote: string, name: string) => quote.toLowerCase().indexOf(name.toLowerCase());

/**
 * One synthesis sentence often names several materials. Show each sentence
 * once, with its materials in the order the sentence names them. A quote that
 * sits inside a longer quote from the same source joins the longer one.
 */
export function groupByQuote(materials: StartingMaterial[]): MaterialGroup[] {
  const exact = new Map<string, MaterialGroup>();
  for (const m of materials) {
    const k = `${m.url}\n${m.quote}`;
    let g = exact.get(k);
    if (!g) exact.set(k, (g = { quote: m.quote, source: m.source, url: m.url, items: [] }));
    g.items.push(m);
  }
  const kept: MaterialGroup[] = [];
  for (const g of [...exact.values()].sort((a, b) => b.quote.length - a.quote.length)) {
    const host = kept.find((k) => k.url === g.url && k.quote.includes(g.quote));
    if (host) host.items.push(...g.items);
    else kept.push(g);
  }
  for (const g of kept) g.items.sort((a, b) => at(g.quote, a.name) - at(g.quote, b.name));
  // Back in the order the sources were given.
  const first = new Map(materials.map((m, i) => [m, i]));
  const order = (g: MaterialGroup) => Math.min(...g.items.map((m) => first.get(m) ?? 0));
  return kept.sort((a, b) => order(a) - order(b));
}

/** Split text so each mention of a name can be marked: odd entries are the mentions. */
export function markParts(text: string, names: string[]): string[] {
  const words = [...new Set(names.filter((n) => n.trim().length > 0))].sort((a, b) => b.length - a.length);
  if (words.length === 0) return [text];
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.split(new RegExp(`(${words.map(esc).join("|")})`, "gi"));
}
