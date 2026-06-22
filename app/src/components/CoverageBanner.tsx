import type { CellState, Coverage } from "@acute/shared";
import { StateBadge } from "./StateBadge";

const STATES: CellState[] = ["verified", "review", "provisional", "unverifiable"];

export function CoverageBanner({ coverage }: { coverage: Coverage }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
      <span>
        <span className="num text-text">{coverage.built_nodes}</span> of{" "}
        <span className="num text-text">{coverage.total_nodes}</span> acute nodes verified ·{" "}
        <span className="num text-text">{coverage.total_tcrs}</span> strata
      </span>
      <span className="flex gap-2.5">
        {STATES.map(
          (s) =>
            coverage.byState[s] > 0 && (
              <span key={s} className="flex items-center gap-1">
                <StateBadge state={s} withLabel />
                <span className="num text-text">{coverage.byState[s]}</span>
              </span>
            ),
        )}
      </span>
      {coverage.unbuilt.length > 0 && (
        <span title={coverage.unbuilt.map((u) => u.name).join(", ")}>
          · <span className="num text-text">{coverage.unbuilt.length}</span> unbuilt → shown Unverifiable
        </span>
      )}
    </div>
  );
}
