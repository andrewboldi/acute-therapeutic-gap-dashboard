import type { ReactNode } from "react";
import type { TCR } from "@acute/shared";
import { comparisonSummary, fmtNum, shortEndpoint } from "../lib/effFormat";
import { gapClassColor } from "../lib/gapColor";
import { Gloss, GlossText } from "./Gloss";

/**
 * The single plain-language sentence that answers the dashboard's whole question:
 * "if you can only use generics, how much of the best treatment do you keep?"
 */
export function ComparisonVerdict({ tcr }: { tcr: TCR }) {
  const s = comparisonSummary(tcr);
  const color = s.gapClass ? gapClassColor(s.gapClass) : "var(--muted)";
  const pct = s.retentionPct;

  let body: ReactNode;
  if (s.noGeneric) {
    body = (
      <>
        No generic-only regimen can be assembled for this stratum — the frontier here has{" "}
        <span className="font-semibold" style={{ color }}>
          no generic substitute
        </span>
        .
      </>
    );
  } else if (pct == null) {
    body = (
      <>
        Efficacy retention for this pair is <span className="text-muted">not yet quantified</span>.
      </>
    );
  } else if (pct >= 99) {
    body = (
      <>
        Generics deliver essentially the <span style={{ color }}>full</span> frontier benefit (
        <Gloss term="R">R</Gloss> ≈ {pct}%) — the best generic-only regimen <em>is</em> the standard
        of care.
      </>
    );
  } else {
    body = (
      <>
        A generic-only regimen keeps{" "}
        <span className="num font-semibold" style={{ color }}>
          {pct}%
        </span>{" "}
        of the frontier's benefit
        {s.gapClass ? (
          <>
            {" "}
            — a{" "}
            <span className="font-semibold" style={{ color }}>
              <Gloss term={s.gapClass}>{s.gapClass}</Gloss>
            </span>{" "}
            gap
          </>
        ) : null}
        .
        {s.absLoss != null && s.absLoss > 0 && s.unit !== "" ? (
          <>
            {" "}
            Going generic costs about{" "}
            <span className="num" style={{ color }}>
              {fmtNum(s.absLoss)}
              {s.unit}
            </span>{" "}
            on <GlossText>{shortEndpoint(s.endpoint)}</GlossText>.
          </>
        ) : null}
      </>
    );
  }
  return <p className="text-sm leading-snug text-text">{body}</p>;
}
