// FDA Orange Book connector → t_cliff for small molecules (§4).
// t_cliff = MAX expiry over ALL listed patents + exclusivities (last blocker to
// fall — encodes patent thickets). The parser is pure and unit-tested; the
// loader is best-effort IO that returns UNVERIFIABLE on any failure (D4).
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { CACHE_DIR, UNVERIFIABLE, type Unverifiable } from "./cache";

const pexec = promisify(execFile);

// FDA "Orange Book Data Files" (Electronic Orange Book zip).
const OB_URL = "https://www.fda.gov/media/76860/download?attachment";

export interface Blocker {
  type: "patent" | "exclusivity";
  no: string; // patent number or exclusivity code
  expiry: string; // ISO date
  use_code?: string;
}

export interface OrangeBookData {
  byIngredient: Map<string, Blocker[]>;
  retrieved: string;
}

const MONTHS: Record<string, string> = {
  Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06",
  Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12",
};

/** Orange Book dates look like "Jun 6, 2025" → "2025-06-06". */
export function obDate(s: string): string | null {
  const m = s.trim().match(/^([A-Za-z]{3})\s+(\d{1,2}),\s+(\d{4})$/);
  if (!m) return null;
  const mm = MONTHS[m[1]!];
  if (!mm) return null;
  return `${m[3]}-${mm}-${m[2]!.padStart(2, "0")}`;
}

function rows(txt: string): string[][] {
  const lines = txt.split(/\r?\n/).filter((l) => l.length > 0);
  lines.shift(); // header
  return lines.map((l) => l.split("~"));
}

/** Parse the three `~`-delimited Orange Book files into blockers by ingredient. */
export function parseOrangeBook(
  productsTxt: string,
  patentTxt: string,
  exclusivityTxt: string,
  retrieved = "1970-01-01",
): OrangeBookData {
  // products.txt: Ingredient~DF;Route~Trade_Name~Applicant~Strength~Appl_Type~Appl_No~Product_No~...
  const keyToIngredient = new Map<string, string>();
  for (const c of rows(productsTxt)) {
    const ingredient = (c[0] ?? "").trim().toUpperCase();
    const applNo = (c[6] ?? "").trim();
    const productNo = (c[7] ?? "").trim();
    if (ingredient && applNo) keyToIngredient.set(`${applNo}/${productNo}`, ingredient);
  }

  const byIngredient = new Map<string, Blocker[]>();
  const push = (ingredient: string, b: Blocker) => {
    const list = byIngredient.get(ingredient) ?? [];
    list.push(b);
    byIngredient.set(ingredient, list);
  };

  // patent.txt: Appl_Type~Appl_No~Product_No~Patent_No~Patent_Expire_Date_Text~...~Patent_Use_Code~...
  for (const c of rows(patentTxt)) {
    const key = `${(c[1] ?? "").trim()}/${(c[2] ?? "").trim()}`;
    const ingredient = keyToIngredient.get(key);
    const expiry = obDate(c[4] ?? "");
    if (ingredient && expiry) {
      push(ingredient, { type: "patent", no: (c[3] ?? "").trim(), expiry, use_code: (c[7] ?? "").trim() || undefined });
    }
  }

  // exclusivity.txt: Appl_Type~Appl_No~Product_No~Exclusivity_Code~Exclusivity_Date
  for (const c of rows(exclusivityTxt)) {
    const key = `${(c[1] ?? "").trim()}/${(c[2] ?? "").trim()}`;
    const ingredient = keyToIngredient.get(key);
    const expiry = obDate(c[4] ?? "");
    if (ingredient && expiry) {
      push(ingredient, { type: "exclusivity", no: (c[3] ?? "").trim(), expiry });
    }
  }

  return { byIngredient, retrieved };
}

/** t_cliff for an ingredient = max blocker expiry. UNVERIFIABLE if not listed. */
export function tCliff(
  data: OrangeBookData,
  ingredient: string,
): { date: string; blockers: Blocker[] } | Unverifiable {
  const blockers = data.byIngredient.get(ingredient.trim().toUpperCase());
  if (!blockers || blockers.length === 0) return UNVERIFIABLE;
  // ISO dates compare correctly as strings.
  const date = blockers.reduce((max, b) => (b.expiry > max ? b.expiry : max), blockers[0]!.expiry);
  return { date, blockers };
}

/** Best-effort live load: download EOBZIP, unzip, parse. UNVERIFIABLE on failure. */
export async function loadOrangeBook(retrieved: string): Promise<OrangeBookData | Unverifiable> {
  try {
    if (!existsSync(CACHE_DIR)) mkdirSync(CACHE_DIR, { recursive: true });
    const zipPath = join(CACHE_DIR, "orange-book.zip");
    const outDir = join(CACHE_DIR, "orange-book");
    const res = await fetch(OB_URL, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) return UNVERIFIABLE;
    writeFileSync(zipPath, Buffer.from(await res.arrayBuffer()));
    await pexec("unzip", ["-o", zipPath, "-d", outDir]);
    return parseOrangeBook(
      readFileSync(join(outDir, "products.txt"), "latin1"),
      readFileSync(join(outDir, "patent.txt"), "latin1"),
      readFileSync(join(outDir, "exclusivity.txt"), "latin1"),
      retrieved,
    );
  } catch {
    return UNVERIFIABLE;
  }
}
