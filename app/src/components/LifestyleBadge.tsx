const TIP =
  "The real frontier for this condition is diet / behaviour change (e.g. early type-2 diabetes → diet + fasting), not a drug. " +
  "Shown only because the lifestyle filter is on — the drug columns are secondary here.";

/** Flags a row whose genuine standard of care is behavioural, not pharmacological. */
export function LifestyleBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span
      title={TIP}
      className="inline-flex items-center gap-1 rounded-full px-1.5 py-px text-[10px] font-medium cursor-help align-middle"
      style={{ color: "var(--gap-mid)", border: "1px solid color-mix(in srgb, var(--gap-mid) 45%, transparent)" }}
    >
      <span aria-hidden>🌱</span>
      {!compact && <span>lifestyle-managed</span>}
    </span>
  );
}
