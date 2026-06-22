import type { CellState } from "@acute/shared";

const MAP: Record<CellState, { glyph: string; label: string; color: string }> = {
  verified: { glyph: "✓", label: "Verified", color: "var(--gap-low)" },
  review: { glyph: "⚠", label: "Review", color: "var(--gap-mid)" },
  provisional: { glyph: "◑", label: "Provisional", color: "var(--muted)" },
  unverifiable: { glyph: "∅", label: "Unverifiable", color: "var(--gap-high)" },
};

export function StateBadge({ state, withLabel = false }: { state: CellState; withLabel?: boolean }) {
  const m = MAP[state];
  return (
    <span
      title={m.label}
      aria-label={m.label}
      className="inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap"
      style={{ color: m.color }}
    >
      <span aria-hidden>{m.glyph}</span>
      {withLabel && <span>{m.label}</span>}
    </span>
  );
}
