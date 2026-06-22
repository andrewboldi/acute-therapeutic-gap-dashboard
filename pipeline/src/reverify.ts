// §6 hardening — staleness / re-verification scheduler. A record whose
// last_verified exceeds its domain interval is STALE and re-queued. Fast-moving
// domains (oncology, antimicrobials) re-verify yearly; stable emergency drugs
// every 3 years.
import type { TCR } from "@acute/shared";

export const REVERIFY_DAYS = {
  oncology: 365,
  antimicrobial: 365,
  stable_emergency: 1095,
} as const;

export function intervalForSystem(system: string): number {
  const s = system.toLowerCase();
  if (s.includes("oncolog")) return REVERIFY_DAYS.oncology;
  if (s.includes("infect")) return REVERIFY_DAYS.antimicrobial;
  return REVERIFY_DAYS.stable_emergency;
}

export function ageDays(lastVerified: string, now: Date): number {
  const lv = new Date(`${lastVerified.slice(0, 10)}T00:00:00Z`).getTime();
  return (now.getTime() - lv) / 86_400_000;
}

export function isStale(tcr: TCR, now: Date, system: string): boolean {
  return ageDays(tcr.last_verified, now) > intervalForSystem(system);
}

/** TCRs due for re-verification, with the reason. */
export function staleSet(
  tcrs: TCR[],
  now: Date,
  systemOf: (diseaseId: string) => string,
): { tcr: TCR; ageDays: number; interval: number }[] {
  const out: { tcr: TCR; ageDays: number; interval: number }[] = [];
  for (const t of tcrs) {
    const system = systemOf(t.disease_id);
    if (isStale(t, now, system)) {
      out.push({ tcr: t, ageDays: ageDays(t.last_verified, now), interval: intervalForSystem(system) });
    }
  }
  return out;
}
