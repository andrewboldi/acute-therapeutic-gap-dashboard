import type { ReactNode } from "react";

/**
 * Inline, clickable drug name that opens the DrugDetail modal.
 * Stops event propagation so it works inside clickable table rows /
 * cards without also triggering their onClick (e.g. opening the DeepDive).
 */
export function DrugLink({
  inn,
  onOpenDrug,
  children,
}: {
  inn: string;
  onOpenDrug: (inn: string) => void;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpenDrug(inn);
      }}
      onKeyDown={(e) => {
        // Prevent the parent row's Enter/Space handler from also firing.
        if (e.key === "Enter" || e.key === " ") e.stopPropagation();
      }}
      title={`Drug detail: ${inn}`}
      className="inline cursor-pointer underline decoration-dotted decoration-line underline-offset-2 hover:text-text hover:decoration-text/60 transition-colors"
    >
      {children ?? inn}
    </button>
  );
}
