import { useMemo, useState } from "react";
import { scaleLinear, scaleSqrt } from "d3-scale";
import { type Dashboard, type TCR, strataRetention } from "@acute/shared";
import { Gloss } from "../components/Gloss";
import { ViewIntro } from "../components/ViewIntro";
import { gapColor } from "../lib/gapColor";
import { nodesById, weightsMap } from "../lib/selectors";

interface Pt {
  id: string;
  name: string;
  system: string;
  x: number; // burden weight w_i
  y: number; // gap 1 - R
  mortality: number | null;
  tcr: TCR;
}

const STRICT = { treatBiosimilarsAsGeneric: false, excludeShortaged: false };

export function GapLandscape({
  dashboard,
  onSelect,
}: {
  dashboard: Dashboard;
  onSelect: (tcr: TCR) => void;
}) {
  const byId = useMemo(() => nodesById(dashboard), [dashboard]);
  const weights = useMemo(() => weightsMap(dashboard), [dashboard]);
  const [hover, setHover] = useState<Pt | null>(null);

  const { points, noBurden } = useMemo(() => {
    const byDisease = new Map<string, TCR[]>();
    for (const t of dashboard.tcrs) {
      const a = byDisease.get(t.disease_id) ?? [];
      a.push(t);
      byDisease.set(t.disease_id, a);
    }
    const pts: Pt[] = [];
    const nb: Pt[] = [];
    for (const [id, tcrs] of byDisease) {
      const rs = tcrs
        .map((t) => strataRetention(t, STRICT))
        .filter((x): x is number => x != null);
      const rStar = rs.length ? rs.reduce((s, x) => s + x, 0) / rs.length : 0;
      const node = byId.get(id);
      const p: Pt = {
        id,
        name: node?.name ?? id,
        system: node?.system ?? "",
        x: weights.get(id) ?? 0,
        y: 1 - rStar,
        mortality: node?.burden.mortality ?? null,
        tcr: tcrs[0]!,
      };
      (p.x > 0 ? pts : nb).push(p);
    }
    return { points: pts, noBurden: nb };
  }, [dashboard, byId, weights]);

  const W = 760;
  const H = 460;
  const pad = { l: 60, r: 24, t: 24, b: 52 };
  const maxW = Math.max(0.0001, ...points.map((p) => p.x));
  const x = scaleLinear().domain([0, maxW]).range([pad.l, W - pad.r]);
  const y = scaleLinear().domain([0, 1]).range([H - pad.b, pad.t]);
  const size = scaleSqrt()
    .domain([0, Math.max(1, ...points.map((p) => p.mortality ?? 0))])
    .range([5, 22]);

  return (
    <div className="px-4 py-3">
      <ViewIntro
        title="Where generics fall behind, weighted by how common and deadly each condition is"
        lead={
          <>
            Each bubble is a condition; read it as a risk map. The{" "}
            <span className="text-text">bottom</span> (<Gloss term="R">gap</Gloss> ≈ 0) is where{" "}
            <span style={{ color: "var(--gap-low)" }}>generics match the frontier</span> — the best
            generic-only regimen <em>is</em> the standard of care, and most conditions sit here.
            Higher up, generics fall behind; the{" "}
            <span style={{ color: "var(--gap-high)" }}>upper-right</span> is the danger zone — a big
            gap <em>and</em> high population burden. (Upper-<em>left</em> = a big gap, but on a
            low-burden condition.)
          </>
        }
        legend={[
          {
            term: "X-axis",
            def: (
              <>
                burden weight w<sub>i</sub> (share of total <Gloss term="DALY">DALYs</Gloss>)
              </>
            ),
          },
          { term: "Y-axis", def: <><Gloss term="R">gap</Gloss> = 1 − R (how far generics fall behind)</> },
          { term: "Bubble size", def: "annual mortality" },
          { term: "Colour", def: "gap severity — green matches, red falls far behind" },
        ]}
      />
      <div className="overflow-x-auto">
        <svg width={W} height={H} role="img" aria-label="Gap landscape scatter plot" className="max-w-full">
          {/* upper-right danger quadrant */}
          <rect
            x={x(maxW / 2)}
            y={y(1)}
            width={W - pad.r - x(maxW / 2)}
            height={y(0.5) - y(1)}
            fill="var(--gap-high)"
            opacity={0.06}
          />
          <text x={W - pad.r - 6} y={y(0.93)} fontSize={9} fill="var(--gap-high)" textAnchor="end" opacity={0.85}>
            generic-only falls furthest behind
          </text>
          {/* bottom band: generics match the frontier (gap ≈ 0) */}
          <rect
            x={pad.l}
            y={y(0.1)}
            width={W - pad.r - pad.l}
            height={y(0) - y(0.1)}
            fill="var(--gap-low)"
            opacity={0.08}
          />
          <text x={pad.l + 6} y={(y(0) + y(0.1)) / 2 + 3} fontSize={9} fill="var(--gap-low)" opacity={0.9}>
            generics ≈ standard of care
          </text>
          {/* axes */}
          <line x1={pad.l} y1={pad.t} x2={pad.l} y2={H - pad.b} stroke="var(--line)" />
          <line x1={pad.l} y1={H - pad.b} x2={W - pad.r} y2={H - pad.b} stroke="var(--line)" />
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <g key={t}>
              <line x1={pad.l - 4} y1={y(t)} x2={W - pad.r} y2={y(t)} stroke="var(--line)" opacity={0.3} />
              <text x={pad.l - 8} y={y(t) + 3} textAnchor="end" fontSize={10} fill="var(--muted)" className="num">
                {t.toFixed(2)}
              </text>
            </g>
          ))}
          <text x={16} y={H / 2} fontSize={11} fill="var(--muted)" transform={`rotate(-90 16 ${H / 2})`} textAnchor="middle">
            gap (1 − R)
          </text>
          <text x={(W + pad.l) / 2} y={H - 14} fontSize={11} fill="var(--muted)" textAnchor="middle">
            burden weight w_i →
          </text>

          {points.map((p) => (
            <circle
              key={p.id}
              cx={x(p.x)}
              cy={y(p.y)}
              r={p.mortality != null ? size(p.mortality) : 7}
              fill={gapColor(1 - p.y)}
              fillOpacity={0.75}
              stroke="var(--ink)"
              strokeWidth={1.5}
              tabIndex={0}
              role="button"
              aria-label={`${p.name}: gap ${(p.y * 100).toFixed(0)}%`}
              style={{ cursor: "pointer" }}
              onMouseEnter={() => setHover(p)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(p)}
              onClick={() => onSelect(p.tcr)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(p.tcr))}
            />
          ))}

          {hover && (
            <g pointerEvents="none">
              <text x={x(hover.x)} y={y(hover.y) - size(hover.mortality ?? 0) - 6} textAnchor="middle" fontSize={11} fill="var(--text)">
                {hover.name}
              </text>
            </g>
          )}
        </svg>
      </div>
      {hover && (
        <div className="num text-xs text-muted">
          {hover.name} — w<sub>i</sub> {hover.x.toFixed(3)} · gap {(hover.y * 100).toFixed(0)}% · R{" "}
          {(1 - hover.y).toFixed(2)}
          {hover.mortality != null ? ` · mortality ${hover.mortality}` : ""}
        </div>
      )}
      {noBurden.length > 0 && (
        <details className="mt-3 text-sm text-fg3">
          <summary className="cursor-pointer">
            {noBurden.length} conditions have no Global Burden of Disease estimate (<Gloss term="DALY">DALY</Gloss>), so
            they sit off the burden axis
          </summary>
          <p className="mt-2 text-xs">{noBurden.map((p) => p.name).join(", ")}</p>
        </details>
      )}
    </div>
  );
}
