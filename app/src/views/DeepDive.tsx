import { useEffect } from "react";
import type { DiseaseNode, Regimen, TCR } from "@acute/shared";
import { GapSpectrumBar } from "../components/GapSpectrumBar";
import { ConfidenceChip } from "../components/ConfidenceChip";
import { StateBadge } from "../components/StateBadge";
import { RegimenCard } from "../components/RegimenCard";
import { ProvenancePopover } from "../components/ProvenancePopover";
import { formatR, gapClassColor } from "../lib/gapColor";
import { stratumLabel } from "../lib/selectors";

function EmergingBand({ regimens }: { regimens: Regimen[] }) {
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
              <span className="text-text">{r.drugs.map((d) => d.inn).join(" + ")}</span>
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
}: {
  tcr: TCR;
  node: DiseaseNode | undefined;
  onClose: () => void;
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
            <div className="flex items-center gap-3 mt-2">
              <StateBadge state={tcr.state} withLabel />
              <ConfidenceChip c={tcr.confidence} />
              {node?.system && <span className="text-xs text-muted">{node.system}</span>}
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-muted hover:text-text text-xl leading-none">
            ✕
          </button>
        </div>

        {/* Gap summary */}
        {gap && (
          <div className="rounded-lg border border-line bg-panel p-3 mb-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium" style={{ color: gapClassColor(gap.gap_class) }}>
                {gap.gap_class}
              </span>
              <span className="num text-xs text-muted">{gap.evidence_quality.replace(/_/g, " ")}</span>
            </div>
            <div className="flex items-center gap-3">
              <GapSpectrumBar R={gap.efficacy_retention} width={260} height={20} />
              <div className="num text-sm">
                R = {formatR(gap.efficacy_retention)}
                {gap.uncertainty && (
                  <span className="text-muted text-xs"> CI {gap.uncertainty[0]}–{gap.uncertainty[1]}</span>
                )}
              </div>
            </div>
            <div className="text-xs text-muted mt-1">on {gap.endpoint_compared}</div>
          </div>
        )}

        {/* Two columns */}
        <div className="flex flex-col md:flex-row gap-3">
          <RegimenCard title="Frontier SoC" regimen={tcr.frontier_soc} accent="var(--text)" />
          <RegimenCard title="Generic-best" regimen={tcr.generic_best} accent={gap ? gapClassColor(gap.gap_class) : "var(--gap-low)"} />
        </div>

        <EmergingBand regimens={tcr.emerging} />

        {/* Burden + anchors */}
        <div className="mt-4 text-xs text-muted space-y-1">
          {node?.burden && (
            <div>
              Burden:{" "}
              {node.burden.dalys != null ? (
                <span className="num text-text">{node.burden.dalys.toLocaleString()} DALYs</span>
              ) : (
                <span>DALYs unverified</span>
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
