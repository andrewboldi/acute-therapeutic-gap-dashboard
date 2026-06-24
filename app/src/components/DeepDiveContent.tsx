import type { DiseaseNode, Regimen, TCR } from "@acute/shared";
import { gapClassColor } from "../lib/gapColor";
import { stratumLabel } from "../lib/selectors";
import { ConfidenceChip } from "./ConfidenceChip";
import { DrugLink } from "./DrugLink";
import { EffectivenessComparison } from "./EffectivenessComparison";
import { Gloss, GlossText } from "./Gloss";
import { LifestyleBadge } from "./LifestyleBadge";
import { ProvenancePopover } from "./ProvenancePopover";
import { RegimenCard } from "./RegimenCard";
import { StateBadge } from "./StateBadge";

function EmergingBand({
  regimens,
  onOpenDrug,
}: {
  regimens: Regimen[];
  onOpenDrug: (inn: string) => void;
}) {
  if (regimens.length === 0) return null;
  return (
    <div className="mt-4 rounded-lg border border-dashed border-line p-3" style={{ background: "repeating-linear-gradient(45deg, transparent, transparent 8px, rgba(255,255,255,0.015) 8px, rgba(255,255,255,0.015) 16px)" }}>
      <h3 className="text-xs uppercase tracking-wide text-muted mb-2">
        Emerging — investigational, NOT standard of care
      </h3>
      <ul className="space-y-2">
        {regimens.map((r, i) => (
          <li key={i} className="text-sm">
            <div className="flex items-center justify-between">
              <span className="text-text">
                {r.drugs.map((d, j) => (
                  <span key={`${d.inn}-${j}`}>
                    {j > 0 && " + "}
                    <DrugLink inn={d.inn} onOpenDrug={onOpenDrug} />
                  </span>
                ))}
              </span>
              <span className="num text-xs" style={{ color: "var(--gap-mid)" }}>
                {r.status}
              </span>
            </div>
            <div className="text-muted text-xs">{r.mechanism_class}</div>
            <ProvenancePopover evidence={r.evidence} label="emerging">
              <span className="text-xs">{r.evidence.length} ref(s)</span>
            </ProvenancePopover>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The disease deep-dive BODY, rendered inline (no modal chrome). Shared by the
 * Master Grid's persistent right pane and the global DeepDive modal wrapper.
 */
export function DeepDiveContent({
  tcr,
  node,
  onOpenDrug,
}: {
  tcr: TCR;
  node: DiseaseNode | undefined;
  onOpenDrug: (inn: string) => void;
}) {
  const gap = tcr.gap;
  return (
    <div>
      <div className="mb-4">
        <h2 className="text-lg font-semibold">{node?.name ?? tcr.disease_id}</h2>
        <div className="num text-xs text-muted mt-0.5">{stratumLabel(tcr.stratum)}</div>
        <div className="flex items-center gap-3 mt-2 flex-wrap">
          <StateBadge state={tcr.state} withLabel />
          <ConfidenceChip c={tcr.confidence} />
          {node?.system && <span className="text-xs text-muted">{node.system}</span>}
          {node?.lifestyle_modifiable && <LifestyleBadge />}
        </div>
      </div>

      {/* How this disease works — plain-language pathophysiology */}
      {node?.description && (
        <details open className="mb-4">
          <summary className="text-xs uppercase tracking-wide text-muted mb-1.5 cursor-pointer">
            How this disease works
          </summary>
          <p className="text-sm leading-relaxed text-text">
            <GlossText>{node.description}</GlossText>
          </p>
        </details>
      )}

      {/* Head-to-head effectiveness: frontier, generic, and the difference */}
      <div className="mb-4">
        <h3 className="text-xs uppercase tracking-wide text-muted mb-1.5">
          Effectiveness — frontier vs generic-only
        </h3>
        <EffectivenessComparison tcr={tcr} />
      </div>

      {/* Two columns */}
      <h3 className="text-xs uppercase tracking-wide text-muted mb-1.5">
        Regimen detail — what's in each arm
      </h3>
      <div className="flex flex-col md:flex-row gap-3">
        <RegimenCard title="Frontier SoC" regimen={tcr.frontier_soc} accent="var(--text)" onOpenDrug={onOpenDrug} />
        <RegimenCard title="Generic-best" regimen={tcr.generic_best} accent={gap ? gapClassColor(gap.gap_class) : "var(--gap-low)"} onOpenDrug={onOpenDrug} />
      </div>

      <EmergingBand regimens={tcr.emerging} onOpenDrug={onOpenDrug} />

      {/* Burden + anchors */}
      <div className="mt-4 text-xs text-muted space-y-1">
        {node?.burden && (
          <div>
            Burden:{" "}
            {node.burden.dalys != null ? (
              <span className="num text-text">{node.burden.dalys.toLocaleString()} <Gloss term="DALY">DALYs</Gloss></span>
            ) : (
              <span><Gloss term="DALY">DALYs</Gloss> unverified</span>
            )}
            {node.burden.mortality != null && (
              <span className="num"> · mortality {node.burden.mortality}</span>
            )}
            {node.burden.evidence && (
              <>
                {" "}
                <ProvenancePopover evidence={[node.burden.evidence]} label="burden">
                  <span>source</span>
                </ProvenancePopover>
              </>
            )}
          </div>
        )}
        {tcr.guideline_anchor.length > 0 && (
          <div>
            Guideline anchor:{" "}
            <ProvenancePopover evidence={tcr.guideline_anchor} label="guideline anchor">
              <span>{tcr.guideline_anchor.length} source(s)</span>
            </ProvenancePopover>
          </div>
        )}
        <div className="num">last verified {tcr.last_verified}</div>
      </div>
    </div>
  );
}
