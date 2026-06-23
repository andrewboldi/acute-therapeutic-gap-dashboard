// openFDA connectors → N_gen (count of marketed ANDAs) and S (shortage) (§4).
// openFDA returns HTTP 404 with code NOT_FOUND for a zero-match search — that is
// a valid empty answer (n=0), NOT unreachable. Only genuine errors/timeouts →
// UNVERIFIABLE, so we never confuse "no generic exists" with "couldn't check".
import { UNVERIFIABLE, type Unverifiable } from "./cache";

const BASE = "https://api.fda.gov";
type FetchImpl = typeof fetch;

async function ofdaResults(
  url: string,
  fetchImpl: FetchImpl,
  timeoutMs = 20_000,
): Promise<unknown[] | Unverifiable> {
  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (res.status === 404) {
      const body = (await res.json().catch(() => ({}))) as { error?: { code?: string } };
      return body?.error?.code === "NOT_FOUND" ? [] : UNVERIFIABLE;
    }
    if (!res.ok) return UNVERIFIABLE;
    const data = (await res.json()) as { results?: unknown[] };
    return data.results ?? [];
  } catch {
    return UNVERIFIABLE;
  }
}

interface DrugsFdaRow {
  application_number?: string;
  products?: Array<{ marketing_status?: string }>;
}

const MARKETED = new Set(["Prescription", "Over-the-counter"]);

export interface GenericCount {
  n: number;
  applications: string[];
  source: string;
}

/** Count distinct ANDA applications with ≥1 actively-marketed product. */
export async function countMarketedGenerics(
  ingredient: string,
  fetchImpl: FetchImpl = fetch,
): Promise<GenericCount | Unverifiable> {
  const q = encodeURIComponent(`openfda.generic_name:"${ingredient}"`);
  const url = `${BASE}/drug/drugsfda.json?search=${q}&limit=100`;
  const results = await ofdaResults(url, fetchImpl);
  if (results === UNVERIFIABLE) return UNVERIFIABLE;

  const marketed = new Set<string>();
  for (const r of results as DrugsFdaRow[]) {
    const appNo = r.application_number ?? "";
    if (!appNo.startsWith("ANDA")) continue; // generics only (not brand NDAs)
    if ((r.products ?? []).some((p) => MARKETED.has(p.marketing_status ?? ""))) {
      marketed.add(appNo);
    }
  }
  return { n: marketed.size, applications: [...marketed], source: url };
}

export interface SponsorCount {
  count: number;
  sponsors: string[];
  source: string;
}

/**
 * Count distinct independent manufacturers marketing a drug. For an off-patent
 * BIOLOGIC, ≥2 independent marketed manufacturers ≈ generic-like multi-source
 * availability even without a formal 351(k) biosimilar (e.g. regular insulin:
 * Lilly / Baxter / MannKind).
 */
export async function marketedSponsors(
  ingredient: string,
  fetchImpl: FetchImpl = fetch,
): Promise<SponsorCount | Unverifiable> {
  const q = encodeURIComponent(`openfda.generic_name:"${ingredient}"`);
  const url = `${BASE}/drug/drugsfda.json?search=${q}&limit=100`;
  const results = await ofdaResults(url, fetchImpl);
  if (results === UNVERIFIABLE) return UNVERIFIABLE;
  const sponsors = new Set<string>();
  for (const r of results as Array<{ sponsor_name?: string; products?: Array<{ marketing_status?: string }> }>) {
    if ((r.products ?? []).some((p) => MARKETED.has(p.marketing_status ?? "")) && r.sponsor_name) {
      sponsors.add(r.sponsor_name.toUpperCase());
    }
  }
  return { count: sponsors.size, sponsors: [...sponsors], source: url };
}

export interface FirstGenericDate {
  /** ISO yyyy-mm-dd of the earliest ANDA ORIG approval, or null if none recorded. */
  date: string | null;
  application?: string; // the ANDA that carried the earliest approval
  source: string;
}

interface DrugsFdaSubmission {
  submission_type?: string;
  submission_status?: string;
  submission_status_date?: string; // YYYYMMDD (Drugs@FDA convention)
}
interface DrugsFdaAndaRow {
  application_number?: string;
  submissions?: DrugsFdaSubmission[];
}

/** YYYYMMDD → YYYY-MM-DD (Drugs@FDA submission_status_date). */
function fdaCompactDate(s: unknown): string | null {
  if (typeof s !== "string") return null;
  const m = s.trim().match(/^(\d{4})(\d{2})(\d{2})$/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/**
 * First-generic date for a small-molecule ingredient = the EARLIEST original
 * (submission_type=ORIG, submission_status=AP) approval across all ANDA
 * applications whose openfda.generic_name matches the INN. Sorting ascending by
 * submission date guarantees the earliest record is on the first page even when
 * an ingredient has >limit ANDAs. Returns date:null when openFDA records no
 * approved ANDA (anti-hallucination: caller leaves first_generic_date unset),
 * and UNVERIFIABLE only on a genuine fetch error.
 */
export async function firstAndaApprovalDate(
  ingredient: string,
  fetchImpl: FetchImpl = fetch,
): Promise<FirstGenericDate | Unverifiable> {
  const q = encodeURIComponent(`openfda.generic_name:"${ingredient}" AND application_number:ANDA*`);
  const url = `${BASE}/drug/drugsfda.json?search=${q}&sort=submissions.submission_status_date:asc&limit=100`;
  const results = await ofdaResults(url, fetchImpl);
  if (results === UNVERIFIABLE) return UNVERIFIABLE;

  let earliest: string | null = null;
  let earliestApp: string | undefined;
  for (const r of results as DrugsFdaAndaRow[]) {
    const appNo = r.application_number ?? "";
    if (!appNo.startsWith("ANDA")) continue; // generics only (not brand NDAs)
    for (const s of r.submissions ?? []) {
      if (s.submission_type !== "ORIG" || s.submission_status !== "AP") continue;
      const d = fdaCompactDate(s.submission_status_date);
      if (d && (earliest === null || d < earliest)) {
        earliest = d;
        earliestApp = appNo;
      }
    }
  }
  return { date: earliest, application: earliestApp, source: url };
}

export interface ShortageStatus {
  shortage: boolean;
  since?: string; // ISO — earliest initial_posting_date among CURRENT records
  note?: string; // FDA availability / related_info note (openFDA has no root-cause field)
  source: string;
}

/** MM/DD/YYYY → YYYY-MM-DD. */
function usDate(s: unknown): string | null {
  if (typeof s !== "string") return null;
  const m = s.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[1]!.padStart(2, "0")}-${m[2]!.padStart(2, "0")}` : null;
}

interface ShortageRow {
  status?: string;
  initial_posting_date?: string;
  availability?: string;
  related_info?: string;
}

/** CURRENT shortage + how long (earliest posting) + FDA note. */
export async function inShortage(
  ingredient: string,
  fetchImpl: FetchImpl = fetch,
): Promise<ShortageStatus | Unverifiable> {
  const q = encodeURIComponent(`generic_name:"${ingredient}"`);
  const url = `${BASE}/drug/shortages.json?search=${q}&limit=100`;
  const results = await ofdaResults(url, fetchImpl);
  if (results === UNVERIFIABLE) return UNVERIFIABLE;

  const current = (results as ShortageRow[]).filter((r) => /^current/i.test(r.status ?? ""));
  if (current.length === 0) return { shortage: false, source: url };

  // Earliest posting = longest-running shortage for this ingredient.
  let since: string | undefined;
  for (const r of current) {
    const d = usDate(r.initial_posting_date);
    if (d && (!since || d < since)) since = d;
  }
  const withNote = current.find((r) => r.related_info || r.availability);
  const note = withNote
    ? [withNote.availability, withNote.related_info].filter(Boolean).join(" — ") || undefined
    : undefined;

  return { shortage: true, since, note, source: url };
}
