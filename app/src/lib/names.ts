// FDA files spell names in capitals ("HEPARIN SODIUM", "CHANGZHOU QIANHONG BIO
// PHARMA CO LTD"). These helpers only change letter case for reading; they
// never change the words.

const KEEP_UPPER = new Set(["fd&c", "d&c", "usp", "nf", "ep", "bp", "jp", "ph", "dna", "rna", "peg", "edta", "ii", "iii", "iv", "vi", "hcl", "c1", "uk", "us", "usa", "llc", "lp", "plc", "ag", "sa", "bv", "nv", "kg", "dsm", "csl", "bms", "pvt", "ltd."]);
const FIRM_FORMS: Record<string, string> = {
  ltd: "Ltd", "ltd.": "Ltd.", co: "Co", "co.": "Co.", inc: "Inc", "inc.": "Inc.", corp: "Corp", "corp.": "Corp.",
  gmbh: "GmbH", spa: "SpA", "s.p.a.": "S.p.A.", srl: "Srl", sas: "SAS", sau: "SAU", sl: "SL", pvt: "Pvt",
  "pvt.": "Pvt.", llc: "LLC", lp: "LP", plc: "PLC", ag: "AG", sa: "SA", bv: "BV", "b.v.": "B.V.", nv: "NV",
  kg: "KG", ab: "AB", as: "AS", oy: "Oy", pte: "Pte", pty: "Pty", "s.a.": "S.A.", "s.l.": "S.L.",
};

const isShouting = (s: string) => /[A-Z]/.test(s) && s === s.toUpperCase();

/** "HEPARIN SODIUM" → "heparin sodium"; "FD&C YELLOW NO. 6" → "FD&C yellow No. 6". Mixed case is kept. */
export function ingredientName(name: string): string {
  return chemicalName(name);
}

// Short words that are words, not symbols: "oil of", "-co-" (copolymers).
const SMALL_WORDS = new Set(["of", "in", "to", "by", "or", "as", "at", "an", "on", "is", "co"]);
const FORMULAS = new Set(["hcn", "kcn", "hcl", "hbr", "koh", "nah"]);

/**
 * FDA and reference-book names in capitals, made readable:
 * "7-AMINOCEPHALOSPORANIC ACID" → "7-aminocephalosporanic acid". Formulas,
 * codes, grades and type letters keep their capitals ("HCN", "K2CO3", "SN-38",
 * "K30", "type IIA"), as do locants and stereo prefixes ("N,N-", "L-", "DL-");
 * o-, m- and p- before a name are ortho, meta and para. Mixed case is kept.
 */
export function chemicalName(name: string): string {
  if (!isShouting(name)) return name;
  const parts = name.split(/(\s+|[(),;:/[\]-])/);
  return parts
    .map((w, i) => {
      const lw = w.toLowerCase();
      if (lw === "no.") return "No.";
      if (KEEP_UPPER.has(lw) || FORMULAS.has(lw)) return w;
      if (/^[omp]$/.test(lw) && parts[i + 1] === "-" && /^[a-z]/i.test(parts[i + 2] ?? "")) return lw;
      if (/^[wv]$/.test(lw) && (parts[i - 1] === "/" || parts[i + 1] === "/")) return lw; // w/w, w/v
      if (lw === "sn" && parts[i + 1] === "-" && /^[a-z]/i.test(parts[i + 2] ?? "")) return lw; // sn-glycero, not SN-38
      if (/^[IVX]+[AB]?$/.test(w)) return w; // type I, IIA
      if (/\d/.test(w) && w.length <= 6) return w;
      if (w.length <= 2 && !SMALL_WORDS.has(lw)) return w;
      return lw;
    })
    .join("");
}

/** Capitalize the first letter (for headings and list starts). */
export function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "CHANGZHOU QIANHONG BIO PHARMA CO LTD" → "Changzhou Qianhong Bio Pharma Co Ltd". Mixed case is kept. */
export function firmName(name: string): string {
  if (!isShouting(name)) return name;
  return name
    .toLowerCase()
    .split(/(\s+|,)/)
    .map((w) => {
      if (FIRM_FORMS[w]) return FIRM_FORMS[w];
      if (KEEP_UPPER.has(w)) return w.toUpperCase();
      return w.replace(/(^|[-(&/'.])([a-z])/g, (_, p: string, c: string) => p + c.toUpperCase());
    })
    .join("");
}

/**
 * Proprietary names for "Sold as": names built on the drug's own name are
 * generic products, not brands. Spellings that differ only in case count once,
 * written the way with the fewest capitals that still starts with one.
 */
export function brandNames(names: string[], inn: string): string[] {
  const stem = inn.toLowerCase().split(/[\s,/-]+/)[0] ?? "";
  const byKey = new Map<string, string[]>();
  for (const raw of names) {
    const n = firmName(raw.trim());
    if (!n || (stem.length >= 4 && n.toLowerCase().includes(stem))) continue;
    const k = n.toLowerCase();
    byKey.set(k, [...(byKey.get(k) ?? []), n]);
  }
  const caps = (s: string) => (s.match(/[A-Z]/g) ?? []).length;
  return [...byKey.values()].map((variants) => {
    const capitalised = variants.filter((v) => /^[A-Z0-9]/.test(v));
    const pool = capitalised.length ? capitalised : variants;
    return pool.reduce((best, v) => (caps(v) < caps(best) ? v : best));
  });
}

/** Dosage forms: "INJECTION, SOLUTION" → "injection, solution". */
export function formName(form: string): string {
  return form.toLowerCase();
}

/** Latin binomials FDA uses for source organisms, with their everyday names. */
const ORGANISMS: Record<string, string> = {
  "sus scrofa": "pig",
  "bos taurus": "cattle",
  "ovis aries": "sheep",
  "gallus gallus": "chicken",
  "homo sapiens": "human",
  "escherichia coli": "bacterium",
  "cricetulus griseus": "Chinese hamster",
  "mus musculus": "mouse",
  "saccharomyces cerevisiae": "baker's yeast",
  "zea mays": "corn",
  "solanum tuberosum": "potato",
  "oryza sativa": "rice",
  "triticum aestivum": "wheat",
  "glycine max": "soybean",
  "dactylopius coccus": "cochineal insect",
};

export function organismGloss(latin: string): string | null {
  const k = latin.toLowerCase();
  for (const [lat, common] of Object.entries(ORGANISMS)) if (k.includes(lat)) return common;
  return null;
}

export function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
}

/** "A, B and C" */
export function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/**
 * Names from FDA's substance registry for what a drug is made from, such as
 * "SUS SCROFA INTESTINAL MUCOSA", made readable: "Sus scrofa (pig) intestinal mucosa".
 * Only case changes and a gloss in parentheses; the words stay FDA's.
 */
export function materialName(text: string): string {
  const base = chemicalName(text);
  const lower = base.toLowerCase();
  for (const [latin, common] of Object.entries(ORGANISMS)) {
    const at = lower.indexOf(latin);
    if (at < 0) continue;
    const binomial = base.slice(at, at + latin.length);
    const formatted = binomial.charAt(0).toUpperCase() + binomial.slice(1).toLowerCase();
    return cap(`${base.slice(0, at)}${formatted} (${common})${base.slice(at + latin.length)}`);
  }
  return cap(base);
}
