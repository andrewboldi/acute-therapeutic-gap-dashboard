import { useEffect } from "react";
import { DrugDetailContent } from "./DrugDetailContent";

/**
 * Modal wrapper for the drug detail — fixed inset-0 backdrop + right-side panel
 * with Esc-to-close. Used for drug clicks coming from the Master Grid / Deep
 * Dive. The Drug Encyclopedia renders <DrugDetailContent> inline instead.
 */
export function DrugDetail({ inn, onClose }: { inn: string | null; onClose: () => void }) {
  useEffect(() => {
    if (!inn) return;
    const onEsc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onEsc);
    return () => document.removeEventListener("keydown", onEsc);
  }, [inn, onClose]);

  if (!inn) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Drug detail"
    >
      <button className="absolute inset-0 bg-black/50" aria-label="Close" onClick={onClose} />
      <div className="relative w-full max-w-3xl h-full overflow-y-auto bg-ink border-l border-line p-5 shadow-2xl">
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 text-muted hover:text-text text-xl leading-none"
        >
          ✕
        </button>
        <DrugDetailContent inn={inn} />
      </div>
    </div>
  );
}
