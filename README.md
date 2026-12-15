# Upstream: where medicines come from

Pick a condition, see the drugs that treat it, and follow each one upstream: what it is made from, who makes the active ingredient, and where the finished medicine is made, country by country. Everything comes from FDA's public records and reference books and links back to them. Where the records are silent, the page says so instead of guessing.

**[Open the site](https://andrewboldi.github.io/acute-therapeutic-gap-dashboard/)**

![The home page: a search box and heparin's chain, from pig intestinal mucosa to heparin sodium to the injection](docs/img/home.png)

## What it shows

**Each drug as a chain of three steps.** Every step names the material itself, not just a category:

1. **Made from**: the source material. That is pig intestinal mucosa for heparin, Chinese hamster ovary cells for many antibodies, and 4-chloro-2-nitroaniline for albendazole.
2. **Active ingredient**: the exact form in the products (heparin sodium, not just heparin), with its structure, and the firms registered with FDA to supply it, by country.
3. **Finished drug**: the dosage forms, the sites the labels name as making, testing and packing it, and every inactive ingredient.

Each step has a bar showing which countries it happens in, colored by region (United States, India, China, Europe, elsewhere).

![Albendazole: made from 4-chloro-2-nitroaniline, with the reference-book passage that names each material](docs/img/drug.png)

**The reverse view.** Pick a country to see every drug with a step there, and the conditions that depend on them. Pick an ingredient to see who supplies it and every drug that contains it.

![India: 343 of the 491 drugs on the site have at least one step there](docs/img/country.png)

**Treatment gaps.** For each condition, how much of the best treatment's benefit you keep using only generic drugs, built from cited trials and guidelines.

![Treatment gaps by condition](docs/img/gaps.png)

## Where the data comes from

| Source | What it gives |
|---|---|
| FDA Drug Establishments Current Registration Site | the firm and country behind every registered site |
| FDA NDC unfinished drugs | firms registered to supply each active ingredient in bulk, and crude forms |
| openFDA NDC directory | every product sold in the US, by application |
| DailyMed product labels | the sites each label names, exact active and inactive ingredients, source statements |
| FDA Global Substance Registration System | what each ingredient is: structure, formula, source organism or material |
| PubChem Methods of Manufacturing | verbatim process notes from reference books |
| FDA Orange and Purple Books, openFDA, PubMed, ClinicalTrials.gov | the treatment comparisons |

As of the last build: 491 drugs, 5,215 labels read, 894 named sites, 358 drugs whose labels name a manufacturing site, 441 with a registered ingredient supplier, and 225 with materials named in their sources.

The materials for each drug (starting materials, reagents, intermediates, biological sources) were picked out of the source passages by a language model. A program keeps one only when its name appears in a quote copied exactly from the source, and the site shows that quote beside every material. [`data/supply-chain.README.md`](data/supply-chain.README.md) describes the file, every source, and how each field is derived.

## Limits

- The records cover drugs sold in the US. Other countries' supply chains differ.
- Being registered to supply an ingredient does not mean a firm supplies any given product today. Labels are stronger evidence but name ingredient makers less often than finished-drug sites.
- Labels name sites only sometimes. A drug with no sites listed may still be made in many places.
- Starting materials are rarely public, and reference books describe how a drug was first made, not necessarily how it is made now.
- FDA's registry lists a contact person and email for each site. The pipeline never reads them, and a test fails if an email address reaches the published data.

## Run it

```bash
npm install
npm test        # 233 tests: name matching, chain assembly, verification, the published data itself
npm run dev     # open the printed localhost URL
```

The site reads `data/dashboard.json`, `data/drugs.json` and `data/supply-chain.json`, all committed. To rebuild the supply chains from the sources:

```bash
npm run supply:harvest   # openFDA products and DailyMed labels (cached in data/cache/)
npm run supply:enrich    # FDA substance records and PubChem manufacturing notes
npm run supply:build     # data/supply-chain.json and the structure drawings
```

To rebuild the treatment comparisons:

```bash
npm run resolve-facts    # FDA Orange Book and openFDA facts → data/drug-facts.json
npm run finalize         # validate, score and write data/dashboard.json
```

Pushing to `main` runs the tests and publishes the site to GitHub Pages (`.github/workflows/pages.yml`).

## Layout

```
packages/shared/   types and engines shared by the pipeline and the site
pipeline/          Node + TypeScript: fetches the public records and writes data/
pipeline/src/supply/   the supply-chain pipeline: harvest, enrich, build, materials
app/               Vite + React + Tailwind site, read-only over data/
data/              the published data (committed)
docs/              build spec, design notes, screenshots
```

## Treatment-gap findings

- **Drug shortages collapse acute care.** Excluding generics in live FDA shortage drops system-wide retention from 91.3% to 52.6%. The cardiovascular contribution (STEMI) falls to 0% because its generic-only pathway depends on heparin, which was in shortage. Epinephrine, dexamethasone, lorazepam and morphine were in shortage too.
- **Ticagrelor is now generic**, closing the STEMI antiplatelet gap.
- **Andexanet alfa was withdrawn from the US market** (December 2025). The anticoagulant-reversal biologics have no generic substitute.
- For most acute emergencies (anaphylaxis, status epilepticus, sepsis, meningitis, postpartum hemorrhage, severe pain), the best treatment is already generic.

More in [`docs/BUILD_SPEC.md`](docs/BUILD_SPEC.md) (data model and algorithms) and [`RUNNING.md`](RUNNING.md) (how the pipeline produces `data/`).

---

*Not medical advice.*
