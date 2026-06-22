// Resilient connector primitives (Decision D4: try live, flag on failure).
// fetchJson NEVER throws — a failure returns {ok:false} so callers mark the
// affected cell UNVERIFIABLE rather than guessing (A0.2). cached() memoizes to
// disk with a TTL so re-runs don't re-hammer the FDA endpoints.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const CACHE_DIR = join(process.cwd(), "data", "cache");

export type FetchResult<T> = { ok: true; data: T } | { ok: false; reason: string };

/** Sentinel for a value that could not be verified after retries. */
export const UNVERIFIABLE = "UNVERIFIABLE" as const;
export type Unverifiable = typeof UNVERIFIABLE;
export const isUnverifiable = (v: unknown): v is Unverifiable => v === UNVERIFIABLE;

export interface FetchOpts {
  retries?: number;
  timeoutMs?: number;
  backoffMs?: number;
  headers?: Record<string, string>;
  fetchImpl?: typeof fetch; // injectable for tests
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchJson<T = unknown>(
  url: string,
  opts: FetchOpts = {},
): Promise<FetchResult<T>> {
  const { retries = 3, timeoutMs = 20000, backoffMs = 250, headers, fetchImpl = fetch } = opts;
  let lastReason = "unknown error";
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
      if (res.ok) return { ok: true, data: (await res.json()) as T };
      lastReason = `HTTP ${res.status}`;
    } catch (e) {
      lastReason = e instanceof Error ? e.message : String(e);
    }
    if (attempt < retries) await delay(backoffMs * 2 ** attempt);
  }
  return { ok: false, reason: lastReason };
}

function ensureDir(dir: string): void {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
}

/** On-disk memoization with TTL in days. fn runs only on miss/stale. */
export async function cached<T>(
  key: string,
  ttlDays: number,
  fn: () => Promise<T>,
  baseDir: string = CACHE_DIR,
): Promise<T> {
  ensureDir(baseDir);
  const file = join(baseDir, `${key}.json`);
  if (existsSync(file)) {
    const ageMs = Date.now() - statSync(file).mtimeMs;
    if (ageMs < ttlDays * 86_400_000) {
      return JSON.parse(readFileSync(file, "utf8")) as T;
    }
  }
  const data = await fn();
  writeFileSync(file, JSON.stringify(data));
  return data;
}
