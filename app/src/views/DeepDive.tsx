import { useEffect } from "react";
import type { DiseaseNode, Regimen, TCR } from "@acute/shared";
import { ConfidenceChip } from "../components/ConfidenceChip";
import { DrugLink } from "../components/DrugLink";
import { EffectivenessComparison } from "../components/EffectivenessComparison";
import { Gloss, GlossText } from "../components/Gloss";
import { LifestyleBadge } from "../components/LifestyleBadge";
import { ProvenancePopover } from "../components/ProvenancePopover";
import { RegimenCard } from "../components/RegimenCard";
import { StateBadge } from "../components/StateBadge";
import { gapClassColor } from "../lib/gapColor";
import { stratumLabel } from "../lib/selectors";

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

export function DeepDive({
  tcr,
  node,
  onClose,
  onOpenDrug,
}: {
  tcr: TCR;
  node: DiseaseNode | undefined;
  onClose: () => void;
  onOpenDrug: (inn: string) => void;
}) {
  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onEsc);
    return () => document.removeEventListener("keydown", onEsc);
  }, [onClose]);

  const gap = tcr.gap;
  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label="Disease deep dive">
      <button className="absolute inset-0 bg-black/50" aria-label="Close" onClick={onClose} />
      <div className="relative w-full max-w-3xl h-full overflow-y-auto bg-ink border-l border-line p-5 shadow-2xl">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold">{node?.name ?? tcr.disease_id}</h2>
            <div className="num text-xs text-muted mt-0.5">{stratumLabel(tcr.stratum)}</div>
            <div className="flex items-center gap-3 mt-2 flex-wrap">
              <StateBadge state={tcr.state} withLabel />
              <ConfidenceChip c={tcr.confidence} />
              {node?.system && <span className="text-xs text-muted">{node.system}</span>}
              {node?.lifestyle_modifiable && <LifestyleBadge />}
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-muted hover:text-text text-xl leading-none">
            ✕
          </button>
        </div>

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
    </div>
  );
}
