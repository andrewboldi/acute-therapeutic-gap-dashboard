import { useEffect, useState } from "react";
import { Gloss } from "./Gloss";
import {
  type DrugIndexEntry,
  type ExcipientRecord,
  type Provenance,
  drugsByInn,
} from "../lib/drugs";

const MODALITY_LABEL: Record<string, string> = {
  small_molecule: "small molecule",
  biologic: "biologic",
  cell_gene: "cell / gene therapy",
  device_combo: "device combination",
};

function modalityLabel(modality: DrugIndexEntry["modality"]): string {
  return modality ? (MODALITY_LABEL[modality] ?? modality) : "modality not recorded";
}

/** A clickable source link rendered from a Provenance stamp. */
function SourceLink({ p, label }: { p: Provenance | null; label: string }) {
  if (!p) return null;
  return (
    <a
      href={p.url}
      target="_blank"
      rel="noreferrer"
      className="text-xs text-muted underline decoration-dotted decoration-line underline-offset-2 hover:text-text"
      title={`${p.source} · retrieved ${p.retrieved}`}
    >
      {label}: {p.source}
    </a>
  );
}

/** Monospace value with a copy-to-clipboard button. */
function Copyable({ value, ariaLabel }: { value: string; ariaLabel: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard?.writeText(value).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      },
      () => {},
    );
  };
  return (
    <span className="inline-flex items-baseline gap-1.5 max-w-full">
      <code className="num text-text break-all" style={{ fontSize: 11 }}>
        {value}
      </code>
      <button
        type="button"
        onClick={copy}
        aria-label={`Copy ${ariaLabel}`}
        className="text-muted hover:text-text flex-shrink-0"
        style={{ fontSize: 10 }}
      >
        {copied ? "copied" : "copy"}
      </button>
    </span>
  );
}

function StructureBlock({ entry }: { entry: DrugIndexEntry }) {
  const s = entry.structure;
  if (!s) {
    return (
      <div className="rounded-lg border border-line bg-panel/40 p-3 text-sm">
        <div className="text-text">
          No small-molecule structure — <Gloss term="biologic">biologic</Gloss>
        </div>
        <div className="text-muted text-xs mt-0.5">
          {modalityLabel(entry.modality)} — copied only by{" "}
          <Gloss term="biosimilar">biosimilars</Gloss>, not generics; no 2D structure to draw.
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col sm:flex-row gap-3">
      {s.pubchem_cid != null && (
        <div className="flex-shrink-0">
          <img
            src={`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${s.pubchem_cid}/PNG`}
            alt={`2D chemical structure of ${entry.inn}`}
            width={300}
            height={300}
            loading="lazy"
            className="rounded-lg bg-white p-2"
            style={{ width: 300, height: "auto" }}
          />
          <div className="num text-muted mt-1" style={{ fontSize: 10 }}>
            PubChem CID{" "}
            <a
              href={`https://pubchem.ncbi.nlm.nih.gov/compound/${s.pubchem_cid}`}
              target="_blank"
              rel="noreferrer"
              className="underline decoration-dotted decoration-line underline-offset-2 hover:text-text"
            >
              {s.pubchem_cid}
            </a>
            {s.matched_name && s.matched_name.toLowerCase() !== entry.inn.toLowerCase() && (
              <span> · matched “{s.matched_name}”</span>
            )}
          </div>
        </div>
      )}
      <dl className="flex-1 space-y-2 min-w-0">
        {s.smiles && (
          <div>
            <dt className="text-xs text-muted uppercase tracking-wide">SMILES</dt>
            <dd className="mt-0.5">
              <Copyable value={s.smiles} ariaLabel="SMILES" />
            </dd>
          </div>
        )}
        {s.inchikey && (
          <div>
            <dt className="text-xs text-muted uppercase tracking-wide">InChIKey</dt>
            <dd className="mt-0.5">
              <Copyable value={s.inchikey} ariaLabel="InChIKey" />
            </dd>
          </div>
        )}
        <SourceLink p={s.provenance} label="structure" />
      </dl>
    </div>
  );
}

function BrandsBlock({ entry }: { entry: DrugIndexEntry }) {
  if (entry.brands.length === 0) {
    return (
      <p className="text-sm text-muted">
        No brand/trade names listed in the openFDA NDC directory for this generic name.
      </p>
    );
  }
  // Group distinct brand names by manufacturer.
  const byMaker = new Map<string, Set<string>>();
  for (const b of entry.brands) {
    const maker = b.manufacturer ?? "Manufacturer not stated";
    if (!byMaker.has(maker)) byMaker.set(maker, new Set());
    byMaker.get(maker)!.add(b.brand_name);
  }
  const makers = [...byMaker.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  return (
    <div className="space-y-2">
      <ul className="space-y-1.5 text-sm">
        {makers.map(([maker, brands]) => (
          <li key={maker} className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-muted text-xs flex-shrink-0">{maker}</span>
            <span className="text-text">{[...brands].sort().join(", ")}</span>
          </li>
        ))}
      </ul>
      <SourceLink p={entry.brands_provenance} label="brands" />
    </div>
  );
}

function ExcipientTable({ rec }: { rec: ExcipientRecord }) {
  const ndc = rec.product_ndc ? `NDC ${rec.product_ndc}` : "NDC not stated";
  const heading = [rec.brand_name, rec.manufacturer].filter(Boolean).join(" · ");
  return (
    <div className="rounded-lg border border-line overflow-hidden">
      <div className="px-3 py-1.5 bg-panel/60 text-xs flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="text-text">{heading || "Labeled product"}</span>
        <span className="num text-muted" style={{ fontSize: 10 }}>
          {ndc}
        </span>
      </div>
      <table className="w-full text-xs border-collapse">
        <tbody>
          {rec.excipients.map((ex, i) => (
            <tr key={`${ex.name}-${i}`} className="border-t border-line/60">
              <td className="px-3 py-1 text-text">{ex.name}</td>
              <td className="px-3 py-1 num text-muted text-right whitespace-nowrap">
                {ex.quantified && ex.amount ? ex.amount : "amount not stated in label"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FormulationBlock({ entry }: { entry: DrugIndexEntry }) {
  const records = entry.excipient_records.filter((r) => r.excipients.length > 0);
  if (records.length === 0) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-muted">
          Inactive-ingredient list not published in the FDA label for the products checked.
        </p>
        <SourceLink p={entry.excipients_provenance} label="labels checked" />
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {records.map((rec, i) => (
        <ExcipientTable key={rec.product_ndc ?? i} rec={rec} />
      ))}
      <SourceLink p={entry.excipients_provenance} label="excipients" />
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-5">
      <h3 className="text-xs uppercase tracking-wide text-muted mb-1.5">{title}</h3>
      {children}
    </div>
  );
}

export function DrugDetail({ inn, onClose }: { inn: string | null; onClose: () => void }) {
  useEffect(() => {
    if (!inn) return;
    const onEsc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onEsc);
    return () => document.removeEventListener("keydown", onEsc);
  }, [inn, onClose]);

  if (!inn) return null;
  const entry = drugsByInn.get(inn);

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Drug detail"
    >
      <button className="absolute inset-0 bg-black/50" aria-label="Close" onClick={onClose} />
      <div className="relative w-full max-w-3xl h-full overflow-y-auto bg-ink border-l border-line p-5 shadow-2xl">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold capitalize">{inn}</h2>
            {entry ? (
              <div className="flex items-center gap-2 mt-1 flex-wrap text-xs">
                <span className="rounded border border-line px-1.5 py-0.5 text-muted">
                  <Gloss term={entry.modality ?? ""}>{modalityLabel(entry.modality)}</Gloss>
                </span>
                <span className="num text-muted">
                  referenced in {entry.ref_count} record{entry.ref_count === 1 ? "" : "s"}
                </span>
                {entry.unii && <span className="num text-muted">UNII {entry.unii}</span>}
              </div>
            ) : (
              <div className="text-xs text-muted mt-1">not sourced yet in the drug index</div>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="text-muted hover:text-text text-xl leading-none"
          >
            ✕
          </button>
        </div>

        {!entry ? (
          <p className="text-sm text-muted">
            “{inn}” is referenced in the therapeutic records but has not been sourced into the drug
            index yet. Structure, brands, and formulation are populated batch-by-batch (most-cited
            drugs first).
          </p>
        ) : (
          <>
            <Section title="2D structure">
              <StructureBlock entry={entry} />
            </Section>

            <Section title="Brand / trade names">
              <BrandsBlock entry={entry} />
            </Section>

            <Section title="Formulation — inactive ingredients (excipients)">
              <FormulationBlock entry={entry} />
            </Section>

            {entry.notes.length > 0 && (
              <Section title="Sourcing notes — what could not be sourced">
                <ul className="text-xs text-muted space-y-1 list-disc pl-4">
                  {entry.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              </Section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
