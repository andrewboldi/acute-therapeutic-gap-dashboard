import type { ReactNode } from "react";

export interface LegendItem {
  term: ReactNode;
  def: ReactNode;
}

/**
 * Consistent per-page explainer: what the view is for (lead) and a compact key
 * to its columns / axes / encodings (legend). Keeps every tab self-describing.
 */
export function ViewIntro({
  title,
  lead,
  legend,
  children,
}: {
  title: string;
  lead: ReactNode;
  legend?: LegendItem[];
  children?: ReactNode;
}) {
  return (
    <section className="mb-3 rounded-lg border border-line bg-panel/40 px-3.5 py-3">
      <h2 className="text-sm font-semibold mb-1">{title}</h2>
      <p className="text-xs text-muted max-w-3xl leading-relaxed">{lead}</p>
      {legend && legend.length > 0 && (
        <dl className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-xs">
          {legend.map((it, i) => (
            <div key={i} className="flex items-baseline gap-1.5">
              <dt className="text-text font-medium whitespace-nowrap">{it.term}</dt>
              <dd className="text-muted">{it.def}</dd>
            </div>
          ))}
        </dl>
      )}
      {children}
    </section>
  );
}
