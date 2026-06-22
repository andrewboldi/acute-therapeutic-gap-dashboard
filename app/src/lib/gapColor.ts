import type { GapClass } from "@acute/shared";

/** Diverging clinical scale: retained (green) → mid (amber) → lost (red). */
export function gapColor(R: number | [number, number] | null | undefined): string {
  if (R == null) return "var(--line)";
  const raw = Array.isArray(R) ? (R[0] + R[1]) / 2 : R;
  const r = Math.round(raw * 1e6) / 1e6; // avoid float-boundary flicker (0.89999…)
  if (r >= 0.9) return "var(--gap-low)";
  if (r >= 0.7) return "color-mix(in oklab, var(--gap-low), var(--gap-mid) 55%)";
  if (r >= 0.4) return "var(--gap-mid)";
  if (r >= 0.2) return "color-mix(in oklab, var(--gap-mid), var(--gap-high) 55%)";
  return "var(--gap-high)";
}

export function gapClassColor(c: GapClass): string {
  switch (c) {
    case "NEGLIGIBLE":
      return "var(--gap-low)";
    case "MODERATE":
      return "color-mix(in oklab, var(--gap-low), var(--gap-mid) 55%)";
    case "SUBSTANTIAL":
      return "var(--gap-mid)";
    case "TRANSFORMATIVE":
      return "var(--gap-high)";
  }
}

/** Render R as a fixed-precision string or a range. */
export function formatR(R: number | [number, number] | null | undefined): string {
  if (R == null) return "—";
  if (Array.isArray(R)) return `${R[0].toFixed(2)}–${R[1].toFixed(2)}`;
  return R.toFixed(2);
}
