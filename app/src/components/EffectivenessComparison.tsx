import type { TCR } from "@acute/shared";
import { effDiff, effShort, shortEndpoint } from "../lib/effFormat";
import { formatR, gapClassColor } from "../lib/gapColor";
import { AbsoluteEfficacyBadge } from "./AbsoluteEfficacyBadge";
import { ComparisonVerdict } from "./ComparisonVerdict";
import { Gloss, GlossText } from "./Gloss";

function Bar({
  label,
  value,
  ci,
  frac,
  color,
}: {
  label: string;
  value: string;
  ci?: [number, number];
  frac: number;
  color: string;
}) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="w-24 text-muted text-xs flex-shrink-0">{label}</span>
      <div className="flex-1 h-6 bg-ink rounded relative overflow-hidden border border-line">
        <div
          className="h-full"
          style={{ width: `${Math.max(2, Math.min(100, frac * 100))}%`, background: color, opacity: 0.45 }}
        />
        <span className="absolute inset-0 flex items-center px-2 num text-text" style={{ fontSize: 12 }}>
          {value}
          {ci ? <span className="text-muted ml-1">({ci[0]}–{ci[1]})</span> : null}
        </span>
      </div>
    </div>
  );
}

/**
 * Head-to-head effectiveness, three coordinated registers:
 *   1. a plain-language verdict (the hero — what you keep / give up);
 *   2. a kept-vs-lost bar (the gap as an explicit region, comparable across diseases);
 *   3. the native-unit values + exact R (the clinical detail).
 */
export function EffectivenessComparison({ tcr }: { tcr: TCR }) {
  const f = tcr.frontier_soc.efficacy;
  const g = tcr.generic_best?.efficacy ?? null;
  const frontierAE = tcr.frontier_soc.absolute_efficacy;
  const genericAE = tcr.generic_best?.absolute_efficacy ?? null;
  const { retention } = effDiff(tcr);
  const gapClass = tcr.gap?.gap_class ?? (tcr.generic_best == null ? ("TRANSFORMATIVE" as const) : null);
  const color = gapClass ? gapClassColor(gapClass) : "var(--muted)";
  const endpoint = tcr.gap?.endpoint_compared || f.endpoint;
  const rDisplay = tcr.gap?.efficacy_retention ?? (tcr.generic_best == null ? 0 : null);
  const keptPct = retention == null ? null : Math.max(0, Math.min(100, Math.round(retention * 100)));

  return (
    <div className="rounded-lg border border-line bg-panel p-3">
      <ComparisonVerdict tcr={tcr} />

      {/* kept vs lost — the gap as an explicit, cross-disease-comparable region */}
      {keptPct != null && (
        <div className="mt-3">
          <div className="flex h-7 rounded overflow-hidden border border-line text-[11px]" aria-hidden>
            {keptPct > 0 && (
              <div
                className="h-full flex items-center justify-center num"
                style={{ width: `${keptPct}%`, background: color, opacity: 0.55, color: "var(--text)" }}
              >
                {keptPct >= 16 ? `${keptPct}% kept` : ""}
              </div>
            )}
            {keptPct < 100 && (
              <div
                className="h-full flex items-center justify-center num text-muted"
                style={{
                  width: `${100 - keptPct}%`,
                  backgroundImage:
                    "repeating-linear-gradient(45deg, transparent 0, transparent 4px, color-mix(in srgb, var(--gap-high) 32%, transparent) 4px, color-mix(in srgb, var(--gap-high) 32%, transparent) 5px)",
                }}
              >
                {100 - keptPct >= 16 ? `${100 - keptPct}% lost` : ""}
              </div>
            )}
          </div>
          <div className="flex justify-between text-[10px] text-muted mt-1">
            <span>generic-only retains this much…</span>
            <span>…of the frontier standard of care (100%)</span>
          </div>
        </div>
      )}

      {/* absolute quality — how good each arm is *on its own*, not just relative to each other */}
      {(frontierAE || genericAE) && (
        <div className="mt-3 pt-2.5 border-t border-line">
          <div className="text-[10px] uppercase tracking-wide text-muted mb-1.5">
            <Gloss term="absolute efficacy">Absolute quality</Gloss>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span className="text-muted">Frontier:</span>
            {frontierAE ? <AbsoluteEfficacyBadge ae={frontierAE} /> : <span className="text-muted">—</span>}
            <span className="text-muted/60" aria-hidden>·</span>
            <span className="text-muted">Generic-best:</span>
            {genericAE ? <AbsoluteEfficacyBadge ae={genericAE} /> : <span className="text-muted">—</span>}
          </div>
          <div className="text-[10px] text-muted mt-1">
            <Gloss term="R">R</Gloss> compares the two arms; absolute quality is how good each is on its own —
            a high R on two mediocre arms still isn't a good outcome.
          </div>
        </div>
      )}

      {/* native-unit detail */}
      <div className="mt-3 pt-2.5 border-t border-line">
        <div className="text-[10px] uppercase tracking-wide text-muted mb-1.5">
          Native endpoint — <GlossText>{shortEndpoint(endpoint)}</GlossText>
          {f.comparator ? (
            <>
              {" "}vs <GlossText>{shortEndpoint(f.comparator)}</GlossText>
            </>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Bar label="Frontier SoC" value={effShort(f)} ci={f.ci} frac={1} color="var(--text)" />
          <Bar
            label="Generic-best"
            value={g ? effShort(g) : "no generic assemblable"}
            ci={g?.ci}
            frac={retention ?? 0}
            color={color}
          />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
          <span>
            <Gloss term="R">R</Gloss> ={" "}
            <span className="num font-medium" style={{ color }}>
              {formatR(rDisplay)}
            </span>
            <span className="text-muted"> (relative — generic ÷ frontier)</span>
          </span>
          {tcr.gap?.evidence_quality && (
            <span className="text-muted">
              via{" "}
              <Gloss term={tcr.gap.evidence_quality}>
                {tcr.gap.evidence_quality.replace(/_/g, " ")}
              </Gloss>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
