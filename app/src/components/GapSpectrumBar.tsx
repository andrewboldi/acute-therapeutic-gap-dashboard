import { useId } from "react";
import { gapColor } from "../lib/gapColor";

/**
 * Signature element (§10.3): frontier anchored at the right edge (100% efficacy),
 * generic-best positioned by R. The filled portion = retained efficacy, colored
 * on the diverging clinical scale; the hatched right portion = the gap (1 − R) —
 * the benefit you give up by going generic-only.
 */
export function GapSpectrumBar({
  R,
  width = 168,
  height = 16,
}: {
  R: number | [number, number] | null | undefined;
  width?: number;
  height?: number;
}) {
  const hatchId = useId();
  if (R == null) {
    return (
      <svg width={width} height={height} role="img" aria-label="Gap unverifiable">
        <rect x={0} y={height / 2 - 3} width={width} height={6} rx={3} fill="var(--line)" />
        <line
          x1={width / 2}
          y1={height / 2}
          x2={width / 2}
          y2={height / 2}
          stroke="var(--muted)"
          strokeDasharray="2 2"
        />
      </svg>
    );
  }
  const r = Array.isArray(R) ? (R[0] + R[1]) / 2 : R;
  const clamped = Math.max(0, Math.min(1, r));
  const color = gapColor(R);
  const cx = Math.max(4, Math.min(width - 1, width * clamped));
  return (
    <svg width={width} height={height} role="img" aria-label={`Efficacy retention ${(clamped * 100).toFixed(0)}% of frontier; ${(100 - clamped * 100).toFixed(0)}% lost going generic`}>
      <defs>
        <pattern id={hatchId} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={5} height={5} fill="var(--line)" />
          <line x1={0} y1={0} x2={0} y2={5} stroke="var(--gap-high)" strokeWidth={1.4} opacity={0.5} />
        </pattern>
      </defs>
      {/* full track (frontier reference) */}
      <rect x={0} y={height / 2 - 3} width={width} height={6} rx={3} fill="var(--line)" />
      {/* lost portion (the gap) — hatched */}
      {clamped < 0.999 && (
        <rect x={cx} y={height / 2 - 3} width={width - cx} height={6} rx={3} fill={`url(#${hatchId})`} />
      )}
      {/* retained portion */}
      <rect x={0} y={height / 2 - 3} width={cx} height={6} rx={3} fill={color} />
      {/* uncertainty band for ranges */}
      {Array.isArray(R) && (
        <rect
          x={width * Math.max(0, R[0])}
          y={height / 2 - 5}
          width={width * Math.max(0, R[1] - R[0])}
          height={10}
          rx={2}
          fill={color}
          opacity={0.22}
        />
      )}
      {/* generic-best marker */}
      <circle cx={cx} cy={height / 2} r={4} fill={color} stroke="var(--ink)" strokeWidth={1.5} />
      {/* frontier anchor at right */}
      <line x1={width - 1.5} y1={2} x2={width - 1.5} y2={height - 2} stroke="var(--text)" strokeWidth={2.5} />
    </svg>
  );
}
