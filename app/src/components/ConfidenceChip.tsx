export function ConfidenceChip({ c }: { c: number | null }) {
  if (c == null) {
    return (
      <span className="num text-xs text-muted" title="No confidence score">
        —
      </span>
    );
  }
  const pct = Math.round(c * 100);
  const color = c >= 0.75 ? "var(--gap-low)" : c >= 0.5 ? "var(--gap-mid)" : "var(--gap-high)";
  return (
    <span
      className="num text-xs px-1.5 py-0.5 rounded border"
      style={{ borderColor: color, color }}
      title={`Cell confidence  C_cell = T·A·R_ec = ${c.toFixed(3)}`}
    >
      {pct}%
    </span>
  );
}
