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

export interface ShortageStatus {
  shortage: boolean;
  source: string;
}

/** True iff openFDA lists a CURRENT shortage for the ingredient. */
export async function inShortage(
  ingredient: string,
  fetchImpl: FetchImpl = fetch,
): Promise<ShortageStatus | Unverifiable> {
  const q = encodeURIComponent(`generic_name:"${ingredient}"`);
  const url = `${BASE}/drug/shortages.json?search=${q}&limit=50`;
  const results = await ofdaResults(url, fetchImpl);
  if (results === UNVERIFIABLE) return UNVERIFIABLE;
  const active = (results as Array<{ status?: string }>).some(
    (r) => typeof r.status === "string" && /^current/i.test(r.status),
  );
  return { shortage: active, source: url };
}
