// How to find a treatment's drug in US FDA product data when the name the
// treatment record uses is not the US listing name (INN vs USAN, descriptive
// regimen names, combinations written with "/"). These are name equivalences
// only; every fact still comes from the FDA records they find.
//
//   queries: openFDA NDC generic_name search terms (default: the INN itself)
//   match:   the name a product's active ingredients must equal (default: INN)
//   form:    optional dosage-form substring the product must have
//   acceptAll: every product the (specific) query returns is this drug — for
//            vaccines and blood products whose listed actives are strain or
//            protein names that cannot equal the treatment's wording
export interface DrugAlias {
  queries?: string[];
  match?: string;
  form?: string;
  acceptAll?: boolean;
}

export const ALIASES: Record<string, DrugAlias> = {
  "acetylsalicylic acid": { queries: ["aspirin"], match: "aspirin" },
  paracetamol: { queries: ["acetaminophen"], match: "acetaminophen" },
  rifampicin: { queries: ["rifampin"], match: "rifampin" },
  "folinic acid": { queries: ["leucovorin"], match: "leucovorin" },
  ethanol: { queries: ["dehydrated alcohol", "alcohol"], match: "alcohol", form: "INJECTION" },
  "piperacillin-tazobactam": { queries: ["piperacillin"] },
  "ceftolozane-tazobactam": { queries: ["ceftolozane"] },
  "cefepime-enmetazobactam": { queries: ["enmetazobactam"] },
  "artemether/lumefantrine": { queries: ["artemether"] },
  "sacubitril/valsartan": { queries: ["sacubitril"] },
  "budesonide / formoterol": { queries: ["budesonide"] },
  "fluticasone furoate / umeclidinium / vilanterol": { queries: ["umeclidinium"] },
  "bictegravir/emtricitabine/tenofovir alafenamide": { queries: ["bictegravir"] },
  "amphetamine aspartate; amphetamine sulfate; dextroamphetamine saccharate; dextroamphetamine sulfate": {
    queries: ["dextroamphetamine saccharate"],
  },
  "amphotericin b liposomal": { queries: ["amphotericin b liposome"], match: "amphotericin b" },
  // FDA lists Onivyde (liposomal) as plain irinotecan hydrochloride; only its dosage form sets it apart
  "irinotecan liposomal": { queries: ["irinotecan"], match: "irinotecan", form: "POWDER, FOR SOLUTION" },
  "nab-paclitaxel": { queries: ["paclitaxel protein-bound"], match: "paclitaxel" },
  "retinol (vitamin a)": { queries: ["vitamin a"], match: "vitamin a palmitate" },
  "sodium chloride (intravenous crystalloid, 0.9% saline / ringer's lactate)": {
    queries: ["sodium chloride"],
    match: "sodium chloride",
    form: "INJECTION",
  },
  "c1 esterase inhibitor (human)": { queries: ["c1 esterase inhibitor"], match: "c1 esterase inhibitor" },
  "sofosbuvir/velpatasvir": { queries: ["velpatasvir"], match: "sofosbuvir velpatasvir" },
  "digoxin immune fab": { match: "ovine digoxin immune fab" },
  "acellular pertussis vaccine (dtap/tdap, incl. maternal tdap)": { queries: ["acellular pertussis vaccine"], acceptAll: true },
  "tetanus toxoid vaccine (dtap/td/tdap)": { queries: ["tetanus toxoid", "tetanus and diphtheria toxoids"], acceptAll: true },
  "immune globulin intravenous (human)": { queries: ["immune globulin"], match: "human immunoglobulin g" },
  "tetanus immune globulin (human)": { queries: ["tetanus immune globulin"], acceptAll: true },
  "alpha1-proteinase inhibitor (human)": { queries: ["alpha1-proteinase inhibitor"], acceptAll: true },
  // the phrase query keeps plasma-derived factor VIII out; the name matcher cannot tell them apart
  "antihemophilic factor (recombinant)": { queries: ["antihemophilic factor recombinant"], acceptAll: true },
  "lactated ringer's solution": {
    queries: ["sodium lactate"],
    match: "sodium chloride sodium lactate potassium chloride calcium chloride",
    form: "INJECTION",
  },
  "human immune globulin": { queries: ["immune globulin"], match: "human immunoglobulin g" },
  "human immunoglobulin (ivig)": { queries: ["immune globulin"], match: "human immunoglobulin g" },
  "human rabies immune globulin (hrig)": { queries: ["rabies immune globulin"], match: "human rabies virus immune globulin" },
  "measles, mumps, rubella vaccine (mmr)": { queries: ["measles, mumps, and rubella virus vaccine live"], acceptAll: true },
  "recombinant adamts13 (apadamtase alfa)": { queries: ["adamts13"], acceptAll: true },
  "vanzacaftor-tezacaftor-deutivacaftor": { queries: ["vanzacaftor"] },
  "valoctocogene roxaparvovec": { queries: ["valoctocogene roxaparvovec"], acceptAll: true },
  "fecal microbiota, live - jslm (rbx2660)": { queries: ["fecal microbiota"], acceptAll: true },
};

export function aliasFor(inn: string): DrugAlias {
  return ALIASES[inn] ?? {};
}
