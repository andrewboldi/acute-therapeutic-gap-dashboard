import type { DrugComponent, Regimen, TCR } from "@acute/shared";
import { ChainStrand } from "../components/ChainStrand";
import { EffectivenessComparison } from "../components/EffectivenessComparison";
import { GlossText } from "../components/Gloss";
import { ProvenancePopover } from "../components/ProvenancePopover";
import { Gap, PageHeader, Pill, Section } from "../components/ui";
import { type Role, regimensOf, tcrsByDisease } from "../lib/chain";
import { dashboard } from "../lib/data";
import { durationFrom, monthYear } from "../lib/format";
import { cap } from "../lib/names";
import { to, useTitle } from "../lib/router";
import { nodesById } from "../lib/selectors";
import { NotFound } from "./NotFound";

const ROLE_TITLE: Record<Role, string> = {
  frontier: "Standard of care",
  generic: "Best option using only generics",
  emerging: "In trials, not yet standard",
};

export function GenericPill({ d }: { d: DrugComponent }) {
  const g = d.generic_status;
  if (g.in_shortage) {
    const since = g.shortage_since ? ` since ${monthYear(g.shortage_since)}` : "";
    return <Pill tone="bad">In FDA shortage{since}</Pill>;
  }
  if (g.generic_available === true) return <Pill tone="good">Generic available</Pill>;
  if (g.generic_available === false) return <Pill tone="amber">No generic yet</Pill>;
  return <Pill>Generic status unknown</Pill>;
}

function sameDrugs(a: Regimen, b: Regimen): boolean {
  const k = (r: Regimen) => r.drugs.map((d) => d.inn).sort().join("|");
  return k(a) === k(b);
}

function DrugChainRow({ d }: { d: DrugComponent }) {
  const g = d.generic_status;
  if (d.modality === "device_combo") {
    return (
      <li className="border-t border-rule py-5 first:border-t-0">
        <h4 className="text-lg font-bold w-semi">{cap(d.inn)}</h4>
        <p className="mt-1 text-fg2">A procedure or device rather than a drug, so it has no ingredient chain.</p>
      </li>
    );
  }
  return (
    <li className="border-t border-rule py-5 first:border-t-0">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h4 className="text-lg font-bold w-semi">
          <a className="plain" href={to.drug(d.inn)}>
            {cap(d.inn)}
          </a>
          {d.brand && <span className="ml-2 text-base font-normal text-fg3">{d.brand}</span>}
        </h4>
        <GenericPill d={d} />
      </div>
      {g.in_shortage && g.shortage_note && (
        <p className="mb-3 max-w-prose text-sm text-fg2">
          FDA's shortage listing{g.shortage_since ? `, ${durationFrom(g.shortage_since, dashboard.generated)} after it began` : ""}:{" "}
          <span className="quote text-[15px]">“{g.shortage_note}”</span>
        </p>
      )}
      <ChainStrand inn={d.inn} variant="compact" />
      <div className="mt-3 text-sm">
        <a href={to.drug(d.inn)}>Full chain for {d.inn}</a>
      </div>
    </li>
  );
}

function RegimenBlock({ role, regimen, same }: { role: Role; regimen: Regimen; same?: boolean }) {
  return (
    <div className="border-t-2 border-fg pt-3">
      <h3 className="text-xl font-bold w-semi">{ROLE_TITLE[role]}</h3>
      {(regimen.mechanism_explained || role === "emerging") && (
        <p className="mt-1 max-w-prose text-[15px] text-fg2">
          <GlossText>{regimen.mechanism_explained ?? regimen.mechanism_class}</GlossText>
        </p>
      )}
      {same ? (
        <p className="mt-3 text-fg2">The same drugs as the standard of care: it is already available as generics.</p>
      ) : (
        <ul className="mt-1">
          {regimen.drugs.map((d, i) => (
            <DrugChainRow key={`${d.inn}-${i}`} d={d} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Treatments({ tcr }: { tcr: TCR }) {
  const regs = regimensOf(tcr);
  const emerging = regs.filter((r) => r.role === "emerging");
  return (
    <div className="space-y-10">
      {regs
        .filter((r) => r.role !== "emerging")
        .map(({ role, regimen }) => (
          <RegimenBlock
            key={role}
            role={role}
            regimen={regimen}
            same={role === "generic" && sameDrugs(regimen, tcr.frontier_soc)}
          />
        ))}
      {!tcr.generic_best && (
        <div className="border-t-2 border-fg pt-3">
          <h3 className="text-xl font-bold w-semi">{ROLE_TITLE.generic}</h3>
          <p className="mt-2 max-w-prose text-fg2">
            None. No regimen built only from generic drugs matches this standard of care.
          </p>
        </div>
      )}
      {emerging.length > 0 && (
        <details className="group border-t-2 border-fg pt-3">
          <summary className="flex items-baseline justify-between gap-4">
            <h3 className="text-xl font-bold w-semi">{ROLE_TITLE.emerging}</h3>
            <span className="text-sm text-cobalt">
              <span className="group-open:hidden">Show {emerging.length}</span>
              <span className="hidden group-open:inline">Hide</span>
            </span>
          </summary>
          <div className="mt-2 space-y-8">
            {emerging.map(({ regimen }, i) => (
              <RegimenBlock key={i} role="emerging" regimen={regimen} />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

export function ConditionPage({ id, stratum }: { id: string; stratum: number }) {
  const node = nodesById(dashboard).get(id);
  useTitle(node?.name ?? null);
  if (!node) return <NotFound what="condition" />;
  const tcrs = tcrsByDisease(dashboard).get(id) ?? [];
  const i = Math.min(stratum, Math.max(0, tcrs.length - 1));
  const tcr = tcrs[i];

  return (
    <>
      <PageHeader crumbs={[{ label: "Conditions", href: "#/conditions" }]} title={node.name}>
        <p className="text-base text-fg3">
          {node.system}
          {node.chronicity ? `, ${node.chronicity}` : ""}
        </p>
      </PageHeader>

      {node.description && (
        <div className="mb-8 max-w-prose">
          <h2 className="mb-1 text-sm font-semibold text-fg3">How it works</h2>
          <p className="text-[17px] leading-relaxed">
            <GlossText>{node.description}</GlossText>
          </p>
        </div>
      )}

      {tcrs.length > 1 && (
        <nav aria-label="Patient groups" className="mb-6">
          <div className="mb-2 text-sm font-semibold text-fg3">Treatment differs by patient group</div>
          <div className="flex flex-wrap gap-2">
            {tcrs.map((t, k) => (
              <a
                key={k}
                href={to.condition(id, k)}
                aria-current={k === i ? "page" : undefined}
                className={`plain rounded border px-3 py-1.5 text-sm ${
                  k === i ? "border-fg bg-fg text-paper" : "border-rule-strong bg-surface text-fg2"
                }`}
                style={k === i ? { color: "var(--paper)" } : undefined}
              >
                {groupLabel(t.stratum)}
              </a>
            ))}
          </div>
        </nav>
      )}

      {!tcr ? (
        <Gap>No treatment comparison has been built for this condition yet.</Gap>
      ) : (
        <>
          <Section
            title="Treatments, and what each depends on"
            aside={tcrs.length === 1 ? groupLabel(tcr.stratum) : undefined}
          >
            <p className="mb-8 max-w-prose text-fg2">
              Each drug's chain runs from what it is made from, to its active ingredient, to the finished
              medicine, with the countries of the firms FDA's records tie to each step. Firms registered to
              supply an ingredient may not all supply it today.
            </p>
            <Treatments tcr={tcr} />
          </Section>

          <Section title="How well they work">
            <EffectivenessComparison tcr={tcr} />
            <p className="mt-4 text-sm text-fg2">
              Evidence:{" "}
              <ProvenancePopover evidence={tcr.frontier_soc.evidence} label="Standard of care">
                <span>standard of care ({tcr.frontier_soc.evidence.length})</span>
              </ProvenancePopover>
              {tcr.generic_best && (
                <>
                  ,{" "}
                  <ProvenancePopover evidence={tcr.generic_best.evidence} label="Generic option">
                    <span>generic option ({tcr.generic_best.evidence.length})</span>
                  </ProvenancePopover>
                </>
              )}
              {tcr.guideline_anchor.length > 0 && (
                <>
                  ,{" "}
                  <ProvenancePopover evidence={tcr.guideline_anchor} label="Guidelines">
                    <span>guidelines ({tcr.guideline_anchor.length})</span>
                  </ProvenancePopover>
                </>
              )}
              . Last checked {tcr.last_verified.slice(0, 10)}.
            </p>
          </Section>
        </>
      )}
    </>
  );
}

/** A patient group in words: "1L, high-risk / massive, adult". */
function groupLabel(s: TCR["stratum"]): string {
  return cap([s.line_of_therapy, s.biomarker, s.stage, s.population].filter(Boolean).join(", "));
}
