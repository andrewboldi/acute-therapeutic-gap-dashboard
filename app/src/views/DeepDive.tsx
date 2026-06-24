import { useEffect } from "react";
import type { DiseaseNode, TCR } from "@acute/shared";
import { DeepDiveContent } from "../components/DeepDiveContent";

/**
 * Modal wrapper for the disease deep dive — fixed inset-0 backdrop + right-side
 * panel with Esc-to-close. Used by the Gap Landscape. The Master Grid renders
 * <DeepDiveContent> inline in its persistent right pane instead.
 */
export function DeepDive({
  tcr,
  node,
  onClose,
  onOpenDrug,
}: {
  tcr: TCR;
  node: DiseaseNode | undefined;
  onClose: () => void;
  onOpenDrug: (inn: string) => void;
}) {
  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onEsc);
    return () => document.removeEventListener("keydown", onEsc);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label="Disease deep dive">
      <button className="absolute inset-0 bg-black/50" aria-label="Close" onClick={onClose} />
      <div className="relative w-full max-w-3xl h-full overflow-y-auto bg-ink border-l border-line p-5 shadow-2xl">
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 text-muted hover:text-text text-xl leading-none"
        >
          ✕
        </button>
        <DeepDiveContent tcr={tcr} node={node} onOpenDrug={onOpenDrug} />
      </div>
    </div>
  );
}
