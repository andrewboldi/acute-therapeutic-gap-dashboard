import type { DrugComponent, Regimen } from "@acute/shared";
import type { ReactNode } from "react";
import { dashboard } from "../lib/data";
import { durationFrom, monthYear } from "../lib/format";
import { formatR } from "../lib/gapColor";
import { AbsoluteEfficacyBadge } from "./AbsoluteEfficacyBadge";
import { DrugLink } from "./DrugLink";
import { Gloss, GlossText } from "./Gloss";
import { ProvenancePopover } from "./ProvenancePopover";

function genericLabel(d: DrugComponent): { text: string; color: string } {
  const g = d.generic_status.generic_available;
  if (g === null) return { text: "unverifiable", color: "var(--gap-high)" };
  if (g === false) return { text: "no generic", color: "var(--gap-mid)" };
  if (d.generic_status.in_shortage) return { text: "generic · in shortage", color: "var(--gap-mid)" };
  return { text: "generic", color: "var(--gap-low)" };
}

/** Patent/generic timing line: when can it go generic, or since when has it been. */
function timing(d: DrugComponent): { node: ReactNode } | null {
  const g = d.generic_status.generic_available;
  if (g === false) {
    // On-patent frontier: when can the SoC go generic?
    const cliffYear = d.patent_status.cliff_date?.slice(0, 4);
    return {
      node: cliffYear ? (
        <span>can become generic ~{cliffYear} (<Gloss term="patent cliff">patent cliff</Gloss>)</span>
      ) : (
        <span>on patent (cliff date unverified)</span>
      ),
    };
  }
  if (g === true) {
    // Already generic: show first-generic year if known. Never show cliff_date here —
    // it may reflect a newer-formulation patent (e.g. hydroxyurea), which would mislead.
    const firstYear = d.generic_status.first_generic_date?.slice(0, 4);
    return firstYear ? { node: <span>generic since {firstYear}</span> } : null;
  }
  // g === null: unverifiable — handled by the generic label, no extra timing.
  return null;
}

function DrugRow({ d, onOpenDrug }: { d: DrugComponent; onOpenDrug: (inn: string) => void }) {
  const g = genericLabel(d);
  const t = timing(d);
  return (
    <li className="py-1.5 border-t border-line first:border-0">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-text">
          <DrugLink inn={d.inn} onOpenDrug={onOpenDrug} />
          {d.brand ? <span className="text-muted"> · {d.brand}</span> : null}
        </span>
        <span className="num text-xs" style={{ color: g.color }}>
          {g.text}
        </span>
      </div>
      <div className="num text-muted flex flex-wrap gap-x-3" style={{ fontSize: 10 }}>
        <span><Gloss term={d.modality}>{d.modality.replace(/_/g, " ")}</Gloss></span>
        {d.generic_status.n_anda_marketed != null && (
          <span>{d.generic_status.n_anda_marketed} <Gloss term="ANDA">ANDAs</Gloss></span>
        )}
        {d.generic_status.biosimilars_marketed != null && (
          <span>{d.generic_status.biosimilars_marketed} <Gloss term="biosimilar">biosimilars</Gloss></span>
        )}
        {t && t.node}
      </div>
      {d.generic_status.in_shortage && (
        <div className="text-xs mt-1" style={{ color: "var(--gap-mid)" }}>
          ⚠ FDA shortage
          {d.generic_status.shortage_since
            ? ` since ${monthYear(d.generic_status.shortage_since)} (~${durationFrom(
                d.generic_status.shortage_since,
                dashboard.generated,
              )})`
            : ""}
          {d.generic_status.shortage_note && (
            <span className="text-muted"> · FDA note: {d.generic_status.shortage_note}</span>
          )}
        </div>
      )}
    </li>
  );
}

export function RegimenCard({
  title,
  regimen,
  accent,
  onOpenDrug,
}: {
  title: string;
  regimen: Regimen | null;
  accent: string;
  onOpenDrug: (inn: string) => void;
}) {
  if (!regimen) {
    return (
      <div className="rounded-lg border border-line bg-panel p-4 flex-1">
        <h3 className="text-sm font-semibold mb-2" style={{ color: accent }}>
          {title}
        </h3>
        <p className="text-muted text-sm">
          No generic-only regimen is assemblable for this stratum — the frontier has no
          generic-available equivalent.
        </p>
      </div>
    );
  }
  const e = regimen.efficacy;
  return (
    <div className="rounded-lg border bg-panel p-4 flex-1" style={{ borderColor: accent }}>
      <div className="flex items-center justify-between mb-1">
        <h3 className="text-sm font-semibold" style={{ color: accent }}>
          {title}
        </h3>
        <span className="num text-xs text-muted">{regimen.status.replace(/_/g, " ")}</span>
      </div>
      {regimen.absolute_efficacy && (
        <div className="mb-2">
          <AbsoluteEfficacyBadge ae={regimen.absolute_efficacy} />
        </div>
      )}
      <ul className="mb-3 text-sm">
        {regimen.drugs.map((d, i) => (
          <DrugRow key={`${d.inn}-${i}`} d={d} onOpenDrug={onOpenDrug} />
        ))}
      </ul>
      {regimen.mechanism_explained && (
        <div className="mb-3">
          <div className="text-muted uppercase tracking-wide mb-0.5" style={{ fontSize: 10 }}>
            How it works
          </div>
          <p className="text-sm leading-relaxed text-text">
            <GlossText>{regimen.mechanism_explained}</GlossText>
          </p>
        </div>
      )}
      <dl className="text-xs space-y-1">
        <div className="flex justify-between gap-2">
          <dt className="text-muted">Mechanism</dt>
          <dd className="text-right"><GlossText>{regimen.mechanism_class}</GlossText></dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-muted">Endpoint</dt>
          <dd className="text-right"><GlossText>{e.endpoint}</GlossText></dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-muted">Effect vs {e.comparator}</dt>
          <dd className="num text-right">
            {formatR(e.value)}
            {e.ci ? ` (${e.ci[0]}–${e.ci[1]})` : ""}
          </dd>
        </div>
      </dl>
      <div className="mt-3">
        <ProvenancePopover evidence={regimen.evidence} label={title}>
          <span className="text-xs">citations ({regimen.evidence.length})</span>
        </ProvenancePopover>
      </div>
    </div>
  );
}
