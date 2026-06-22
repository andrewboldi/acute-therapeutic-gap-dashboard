import { type ReactNode, useEffect, useRef, useState } from "react";
import type { EvidenceRef } from "@acute/shared";

function tierColor(tier: number): string {
  if (tier === 0) return "var(--gap-high)";
  if (tier <= 2) return "var(--gap-low)";
  if (tier <= 3) return "var(--gap-mid)";
  return "var(--muted)";
}

/** Wrap any value; one click reveals its EvidenceRefs (P7: ≤2 clicks to receipt). */
export function ProvenancePopover({
  evidence,
  children,
  label,
}: {
  evidence: EvidenceRef[];
  children: ReactNode;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  return (
    <span className="relative inline-block" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={label ? `Show sources for ${label}` : "Show sources"}
        className="cursor-pointer underline decoration-dotted decoration-line underline-offset-2 hover:decoration-text"
      >
        {children}
      </button>
      {open && (
        <div className="absolute z-50 left-0 top-full mt-1 w-80 max-h-72 overflow-auto rounded-md border border-line bg-panel2 p-2 text-xs shadow-2xl">
          <div className="flex items-center justify-between mb-1">
            <span className="text-muted">Sources ({evidence.length})</span>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="text-muted hover:text-text">
              ✕
            </button>
          </div>
          {evidence.length === 0 && <div className="text-gap-high">No evidence ref — naked cell</div>}
          {evidence.map((e, i) => (
            <a
              key={`${e.url}-${i}`}
              href={e.url}
              target="_blank"
              rel="noreferrer"
              className="block py-1.5 border-t border-line first:border-0 hover:bg-panel rounded px-1"
            >
              <div className="flex items-center gap-1.5">
                <span className="num font-semibold" style={{ color: tierColor(e.authority_tier) }}>
                  T{e.authority_tier}
                </span>
                <span className="text-muted uppercase tracking-wide" style={{ fontSize: 10 }}>
                  {e.source_type.replace(/_/g, " ")}
                </span>
                {e.verification?.status === "conflict" && (
                  <span className="text-gap-high" title="Sources conflict">
                    ⚠ conflict
                  </span>
                )}
              </div>
              <div className="text-text leading-snug mt-0.5">{e.citation}</div>
              <div className="num text-muted mt-0.5" style={{ fontSize: 10 }}>
                {e.corpus_tag}
                {e.doi_pmid ? ` · ${e.doi_pmid}` : ""} · {e.retrieved}
              </div>
            </a>
          ))}
        </div>
      )}
    </span>
  );
}
