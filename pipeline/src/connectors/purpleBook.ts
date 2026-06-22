// FDA Purple Book connector → biologic reference product, exclusivity expiry,
// and count of MARKETED biosimilars. Biologics are 351(a) reference products;
// biosimilars are 351(k). Drives the treat_biosimilars_as_generic toggle (§4).
// Parser is pure + tested; loader is best-effort IO (UNVERIFIABLE on failure).
import { UNVERIFIABLE, type Unverifiable } from "./cache";

export interface PurpleRow {
  proper_name: string;
  proprietary_name: string;
  bla_type: string;
  marketing_status: string;
  ref_product_proper: string;
  exclusivity_expiry: string | null;
}

export interface PurpleBookData {
  rows: PurpleRow[];
  retrieved: string;
}

export interface BiologicStatus {
  ref_product: string;
  exclusivity_expiry?: string;
  biosimilars_marketed: number;
  source: string;
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (c !== "\r") field += c;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const MONTHS3: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
};

export function pbDate(s: string): string | null {
  const t = s.trim();
  if (!t) return null;
  let m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); // M/D/YYYY
  if (m) return `${m[3]}-${m[1]!.padStart(2, "0")}-${m[2]!.padStart(2, "0")}`;
  m = t.match(/^([A-Za-z]{3})[a-z]*\s+(\d{1,2}),\s+(\d{4})$/); // Mon D, YYYY
  if (m) {
    const mm = MONTHS3[m[1]!.toLowerCase()];
    return mm ? `${m[3]}-${mm}-${m[2]!.padStart(2, "0")}` : null;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  return null;
}

export function parsePurpleBook(csv: string, retrieved = "1970-01-01"): PurpleBookData {
  const table = parseCsv(csv).filter((r) => r.some((c) => c.trim().length > 0));
  const headerIdx = table.findIndex((r) =>
    r.some((c) => c.trim().toLowerCase() === "proper name"),
  );
  if (headerIdx < 0) return { rows: [], retrieved };
  const headers = table[headerIdx]!.map((h) => h.trim().toLowerCase());

  const col = (pred: (h: string) => boolean) => headers.findIndex(pred);
  const iProper = col((h) => h === "proper name");
  const iPropr = col((h) => h === "proprietary name");
  const iType = col((h) => h.includes("bla type"));
  const iMkt = col((h) => h.includes("marketing status"));
  const iRef = col((h) => h.includes("ref") && h.includes("proper name"));
  const iExcl = col((h) => h.includes("exclusivity expiration"));

  const rows: PurpleRow[] = [];
  for (let r = headerIdx + 1; r < table.length; r++) {
    const c = table[r]!;
    const get = (i: number) => (i >= 0 ? (c[i] ?? "").trim() : "");
    const proper = get(iProper);
    if (!proper) continue;
    rows.push({
      proper_name: proper,
      proprietary_name: get(iPropr),
      bla_type: get(iType),
      marketing_status: get(iMkt),
      ref_product_proper: get(iRef),
      exclusivity_expiry: pbDate(get(iExcl)),
    });
  }
  return { rows, retrieved };
}

const eq = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const isMarketed = (s: string) => /market/i.test(s) && !/discontinu/i.test(s);

export function biologicStatus(
  data: PurpleBookData,
  name: string,
  source = "purple_book",
): BiologicStatus | Unverifiable {
  const ref = data.rows.find(
    (r) => r.bla_type.includes("351(a)") && (eq(r.proper_name, name) || eq(r.proprietary_name, name)),
  );
  if (!ref) return UNVERIFIABLE;
  const biosimilars = data.rows.filter(
    (r) =>
      r.bla_type.includes("351(k)") &&
      eq(r.ref_product_proper, ref.proper_name) &&
      isMarketed(r.marketing_status),
  );
  return {
    ref_product: ref.proper_name,
    exclusivity_expiry: ref.exclusivity_expiry ?? undefined,
    biosimilars_marketed: biosimilars.length,
    source,
  };
}

// Purple Book download URL changes; fetch follows the 302. Best-effort.
const PB_URL = "https://purplebooksearch.fda.gov/files/PurpleBookDataDownload.csv";

export async function loadPurpleBook(retrieved: string): Promise<PurpleBookData | Unverifiable> {
  try {
    const res = await fetch(PB_URL, { redirect: "follow", signal: AbortSignal.timeout(60_000) });
    if (!res.ok) return UNVERIFIABLE;
    return parsePurpleBook(await res.text(), retrieved);
  } catch {
    return UNVERIFIABLE;
  }
}
