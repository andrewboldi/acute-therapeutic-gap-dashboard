import { Fragment, type ReactNode } from "react";
import { glossSegments, lookup } from "../lib/glossary";

/** A single jargon term with a hover-to-define tooltip (dotted underline). */
export function Gloss({ term, children }: { term: string; children?: ReactNode }) {
  const def = lookup(term);
  const label = children ?? term;
  if (!def) return <>{label}</>;
  return (
    <abbr
      title={def}
      className="cursor-help"
      style={{ textDecoration: "underline dotted var(--muted)", textUnderlineOffset: 3 }}
    >
      {label}
    </abbr>
  );
}

/** Prose with every known jargon term auto-wrapped in a hover-to-define tooltip. */
export function GlossText({ children }: { children?: string | null }) {
  if (!children) return null;
  const segs = glossSegments(children);
  return (
    <>
      {segs.map((s, i) =>
        typeof s === "string" ? (
          <Fragment key={i}>{s}</Fragment>
        ) : (
          <Gloss key={i} term={s.term} />
        ),
      )}
    </>
  );
}
