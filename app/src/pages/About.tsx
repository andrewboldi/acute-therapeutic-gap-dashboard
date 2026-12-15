import { PageHeader, Section } from "../components/ui";
import { dashboard } from "../lib/data";
import { useTitle } from "../lib/router";
import { supply } from "../lib/supply";

export function About() {
  useTitle("About the data");
  const c = supply.meta.counts;
  return (
    <>
      <PageHeader title="About the data">
        <p>
          Everything on this site is copied from public records and linked back to them. Nothing is estimated or
          filled in: where the records are silent, the page says so.
        </p>
      </PageHeader>

      <Section title="How a chain is put together">
        <ol className="max-w-prose list-decimal space-y-3 pl-5 text-[17px]">
          <li>
            For each drug, FDA's product directory lists every product sold in the US, grouped by the approved
            application (NDA, ANDA or BLA) it is sold under. We read one label per application, from the company that
            first packaged it, on DailyMed.
          </li>
          <li>
            A label can name the sites that make, test and pack the drug, by D-U-N-S number, with what each does. FDA's
            establishment registry gives each site's country. These are the finished-drug sites, and, when a label
            says so, the active-ingredient sites.
          </li>
          <li>
            The same labels list the exact active ingredient (such as heparin sodium rather than heparin) and every
            inactive ingredient, each with FDA's UNII code. FDA's substance registry says what each code is: its
            structure, or for a natural material, what it is made from.
          </li>
          <li>
            FDA's list of unfinished drugs names every firm registered to supply each active ingredient in bulk, and
            any crude form it is refined from. A firm's country comes from matching its exact name in the
            establishment registry; when the name is missing or ambiguous, the country is left blank.
          </li>
          <li>
            What a drug is made from comes from the substance registry, sentences on the labels themselves, and the
            manufacturing notes PubChem collects from reference books, always quoted word for word.
          </li>
          <li>
            The materials those passages name (starting materials, reagents, intermediates and biological sources)
            were picked out by a language model reading each passage. A material is kept only if a program confirms
            that its name appears in a quote copied exactly from the passage, and the page always shows that quote.
            Solvents, water and unnamed acids or bases are left out. A model can still misjudge a material's role, so
            read the quote.
          </li>
        </ol>
      </Section>

      <Section title="What the records can't tell you">
        <ul className="max-w-prose list-disc space-y-3 pl-5 text-[17px]">
          <li>
            They cover drugs sold in the US. Other countries' supply chains differ.
          </li>
          <li>
            Being registered to supply an ingredient does not mean a firm supplies any given product today. Labels
            are stronger evidence, but name active-ingredient makers less often than finished-drug sites, and brand
            labels name them more often than generics do.
          </li>
          <li>
            Labels name sites only sometimes. A drug with no sites listed may still be made in many places.
          </li>
          <li>
            Some registered suppliers are distributors or compounding suppliers rather than makers.
          </li>
          <li>
            Starting materials are rarely public, and reference books describe how a drug was first made, which may
            not be how any maker makes it today. When the sources name none, the chain shows a gap.
          </li>
        </ul>
      </Section>

      <Section title="Sources">
        <ul className="max-w-prose space-y-4">
          {supply.meta.sources.map((s) => (
            <li key={s.name}>
              <a href={s.url} target="_blank" rel="noreferrer" className="font-semibold">
                {s.name}
              </a>
              <div className="text-[15px] text-fg2">{s.note}</div>
              <div className="text-sm text-fg3">Retrieved {s.retrieved}</div>
            </li>
          ))}
          <li>
            <span className="font-semibold">Treatment comparisons</span>
            <div className="text-[15px] text-fg2">
              Standard-of-care and generic regimens for each condition, built from guidelines, trials, FDA's Orange and
              Purple Books, openFDA, PubMed and ClinicalTrials.gov, each with its citations.
            </div>
            <div className="text-sm text-fg3">Generated {dashboard.generated.slice(0, 10)}</div>
          </li>
        </ul>
      </Section>

      {c && (
        <Section title="In numbers">
          <dl className="grid max-w-2xl grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-[17px]">
            {Object.entries(c).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-right font-semibold num">{v.toLocaleString("en-US")}</dt>
                <dd className="text-fg2">{COUNT_LABEL[k] ?? k}</dd>
              </div>
            ))}
          </dl>
        </Section>
      )}
    </>
  );
}

const COUNT_LABEL: Record<string, string> = {
  drugs: "drugs",
  drugsWithMakers: "drugs whose labels name a manufacturing site",
  drugsWithSuppliers: "drugs with a registered active-ingredient supplier",
  sites: "manufacturing, testing and packing sites",
  substances: "ingredients identified in FDA's substance registry",
  structuresDrawn: "structures drawn",
  drugsWithMaterials: "drugs with materials named in their sources",
  labelsRead: "FDA labels read",
};
