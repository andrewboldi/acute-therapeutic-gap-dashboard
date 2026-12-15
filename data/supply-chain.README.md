# data/supply-chain.json

Each drug's supply chain as FDA's records describe it: what the active ingredient is made from, who is registered to supply it, and which sites make the finished medicine, with the country of every firm. The site reads this file; `pipeline/src/supply/` writes it. The types are in `packages/shared/src/supply.ts`.

Every value is copied from a named public source. An empty list means the source said nothing, not that nothing exists.

## Sources

| Source | What it gives |
|---|---|
| [FDA Drug Establishments Current Registration Site](https://www.accessdata.fda.gov/cder/drls_reg.zip) | D-U-N-S number → firm name and country for every registered site |
| [FDA NDC unfinished drugs](https://www.accessdata.fda.gov/cder/ndc_unfinished.zip) | firms registered to supply each active ingredient in bulk, and any crude form it is refined from |
| [openFDA NDC directory](https://open.fda.gov/apis/drug/ndc/) | every product sold in the US for a drug, grouped by application, with its label set id |
| [DailyMed](https://dailymed.nlm.nih.gov/dailymed/) structured product labels | the sites a label names and what each does; the exact active and inactive ingredients with UNII codes; DESCRIPTION sentences about biological source |
| [FDA Global Substance Registration System](https://gsrs.ncats.nih.gov/) | what each UNII is: kind, formula, weight, structure, and for natural materials the organism, part or parent material |
| [PubChem](https://pubchem.ncbi.nlm.nih.gov/) "Methods of Manufacturing" | manufacturing notes from reference books (Hazardous Substances Data Bank, Merck Index and others), verbatim |

The FDA registry also lists a contact person, phone number and email for each site. The pipeline never reads those columns, and `pipeline/src/supply/data.test.ts` fails if an email address ever appears in this file.

## Shape

```
meta        generated date, sources with retrieval dates, counts
countries   ISO3 → country name as FDA spells it
sites       D-U-N-S → { name, country }
substances  UNII → what the ingredient is (GSRS); structure: true when a drawing exists
drugs       name → DrugChain
```

A `DrugChain` holds:

- `fda`: products, applications, companies and labels read, with the openFDA queries used.
- `forms`: dosage forms with product counts.
- `sites`: sites the labels name (D-U-N-S, operations such as `MANUFACTURE`, `API MANUFACTURE`, `ANALYSIS`, `PACK`, and how many labels name each).
- `components`: one per active moiety (`HEPARIN`), with the exact forms in products (`HEPARIN SODIUM`, by UNII) and the firms registered to supply it in bulk (`kind`: `active`, `crude` or `further_processing`).
- `combinedWith`: set when the drug is sold in the US only inside combination products (piperacillin is sold only with tazobactam). Its sites and inactive ingredients are then those of the combination products.
- `inactive`: inactive ingredients across the labels, with how many products list each, out of `inactiveProducts`.
- `made`: what it is made from:
  - `label`: DESCRIPTION sentences that name a source ("derived from porcine intestinal mucosa").
  - `notes`: PubChem manufacturing notes; `citationOnly` marks notes that only cite where a synthesis was published.
  - `patents`: patents those notes cite.
  - `startingMaterials`: named materials, each with the verbatim quote that names it (below).

## Named materials

Reading free-text notes for chemical names takes judgment, so a language model proposed the materials (starting materials, reagents, intermediates, biological sources, resolving agents) from each drug's label sentences and notes. A proposal is kept only if `pipeline/src/supply/materials.ts` confirms two things: its quote appears word for word in one of that drug's source texts, and the material's name appears in the quote. The source and link always come from the matched text, never from the model. Solvents, water and unnamed acids or bases were left out on purpose. The verified list is `data/supply/starting-materials.json`, and the data tests check that every quote is still found after each rebuild.

A model can misjudge a material's role, and reference books describe how a drug was first made, which may not be how any maker makes it today. The site shows the quote next to every material for that reason.

## Countries

A site's country comes from the FDA registry by D-U-N-S number. A bulk supplier's country comes from matching its exact company name in the registry; when the name is missing, or maps to more than one country, the country is left blank (`null`) and the site shows it as unknown.

## Rebuilding

```bash
npm run supply:harvest     # openFDA products and DailyMed labels (responses cached in data/cache/)
npm run supply:enrich      # GSRS substance records and PubChem manufacturing notes
npm run supply:build       # write data/supply-chain.json and app/public/structures/unii/*.svg

# named materials, when the notes change
npm run supply:materials -- dump /path/to/work.json      # the source texts, per drug
npm run supply:materials -- check /path/to/candidates.json
npm run supply:materials -- ingest /path/to/candidates/   # verify and write data/supply/starting-materials.json
npm run supply:build
```

The first harvest makes thousands of requests and takes a while; later runs read the cache. `npm test` includes the data checks.
