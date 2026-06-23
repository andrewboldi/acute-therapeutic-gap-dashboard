import type { TCR } from "@acute/shared";
import { effDiff, effShort, fmtSigned } from "../lib/effFormat";
import { formatR, gapClassColor } from "../lib/gapColor";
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

/** Head-to-head: frontier effectiveness, generic effectiveness, and the difference. */
export function EffectivenessComparison({ tcr }: { tcr: TCR }) {
  const f = tcr.frontier_soc.efficacy;
  const g = tcr.generic_best?.efficacy ?? null;
  const { absolute, unit, retention } = effDiff(tcr);
  const gapClass = tcr.gap?.gap_class ?? (tcr.generic_best == null ? ("TRANSFORMATIVE" as const) : null);
  const color = gapClass ? gapClassColor(gapClass) : "var(--muted)";
  const endpoint = tcr.gap?.endpoint_compared || f.endpoint;
  const rDisplay = tcr.gap?.efficacy_retention ?? (tcr.generic_best == null ? 0 : null);

  return (
    <div className="rounded-lg border border-line bg-panel p-3">
      <div className="text-xs text-muted mb-2">
        Effectiveness on <span className="text-text"><GlossText>{endpoint}</GlossText></span>
        {f.comparator ? (
          <> vs <GlossText>{f.comparator}</GlossText></>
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
      <div className="mt-2.5 pt-2.5 border-t border-line flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
        <span>
          <span className="text-muted">Difference</span>{" "}
          {absolute != null ? (
            <span className="num font-medium" style={{ color }}>
              {fmtSigned(-Math.abs(absolute), unit)}
            </span>
          ) : (
            <span className="text-muted">—</span>
          )}
        </span>
        <span>
          <Gloss term="R">R</Gloss> ={" "}
          <span className="num font-medium" style={{ color }}>{formatR(rDisplay)}</span>
          {retention != null && (
            <span className="text-muted"> · generic keeps {Math.round(retention * 100)}%</span>
          )}
        </span>
        {gapClass && (
          <span className="font-semibold" style={{ color }}>
            <Gloss term={gapClass}>{gapClass}</Gloss>
          </span>
        )}
        {tcr.gap?.evidence_quality && (
          <span className="text-muted">
            <Gloss term={tcr.gap.evidence_quality}>{tcr.gap.evidence_quality.replace(/_/g, " ")}</Gloss>
          </span>
        )}
      </div>
    </div>
  );
}
