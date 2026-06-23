import type { AbsoluteEfficacyTier, Regimen } from "@acute/shared";

/** Absolute-quality tier metadata: how good an arm is *on its own* (vs R, which only compares arms). */
export const TIER_META: Record<AbsoluteEfficacyTier, { label: string; color: string; def: string }> = {
  curative: {
    label: "Curative",
    color: "var(--gap-low)",
    def: "Eliminates the disease or restores normal life expectancy.",
  },
  disease_modifying: {
    label: "Disease-modifying",
    color: "#34d399",
    def: "Substantially alters the disease course (a large durable outcome gain), but not a cure.",
  },
  symptomatic: {
    label: "Symptomatic",
    color: "var(--gap-mid)",
    def: "Controls symptoms without changing the underlying disease course.",
  },
  marginal: {
    label: "Marginal",
    color: "#fb923c",
    def: "Only a small or modest benefit.",
  },
  supportive_only: {
    label: "Supportive only",
    color: "var(--muted)",
    def: "Supportive/palliative care; no disease-specific efficacy.",
  },
};

/**
 * A small colored pill stating an arm's ABSOLUTE quality tier (curative →
 * supportive_only). Distinct from R, which is only the generic-vs-frontier ratio.
 * Renders nothing when the arm is unclassified.
 */
export function AbsoluteEfficacyBadge({ ae }: { ae?: Regimen["absolute_efficacy"] }) {
  if (!ae) return null;
  const m = TIER_META[ae.tier];
  if (!m) return null;
  return (
    <span
      title={`${m.def}${ae.note ? " — " + ae.note : ""}`}
      aria-label={`Absolute quality: ${m.label}`}
      className="inline-flex items-center rounded-full px-1.5 py-px text-[10px] font-medium whitespace-nowrap cursor-help align-middle"
      style={{
        color: m.color,
        border: "1px solid color-mix(in srgb, currentColor 40%, transparent)",
      }}
    >
      {m.label}
    </span>
  );
}
