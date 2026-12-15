// FDA Structured Product Label (SPL) → compact supply-chain record.
//
// Every DailyMed label carries, besides the prose, two structured blocks we use:
//  - the author block: labeler → registrant → each ESTABLISHMENT that works on
//    the product, identified by D-U-N-S number, with its business operations
//    (MANUFACTURE = makes the finished drug, API MANUFACTURE = makes the active
//    ingredient, ANALYSIS, PACK, LABEL, STERILIZE, …);
//  - the product block: each product's active ingredients (substance + active
//    moiety + UNII) and inactive ingredients (+ UNII), and its dosage form.
// Nothing is inferred: every field is copied from the XML.
import { XMLParser } from "fast-xml-parser";

const DUNS_OID = "1.3.6.1.4.1.519.1";
const UNII_OID = "2.16.840.1.113883.4.9";
const ACTIVE_CLASSES = new Set(["ACTIB", "ACTIM", "ACTIR"]);

export interface SplIngredient {
  name: string;
  unii: string | null;
}

export interface SplActive extends SplIngredient {
  moiety: string | null;
  moietyUnii: string | null;
}

export interface SplProduct {
  ndc: string | null; // product code, e.g. "0013-2576"
  name: string | null; // proprietary name as labeled
  form: string | null; // dosage form, e.g. "INJECTION, SOLUTION"
  actives: SplActive[];
  inactives: SplIngredient[];
}

export interface SplEstablishment {
  duns: string; // no leading zeros
  name: string;
  operations: string[]; // distinct, e.g. ["MANUFACTURE", "ANALYSIS"]
}

export interface SplRecord {
  setid: string;
  version: number | null;
  effective: string | null; // YYYYMMDD
  docType: string | null; // e.g. "HUMAN PRESCRIPTION DRUG LABEL"
  labeler: { name: string; duns: string | null } | null;
  products: SplProduct[];
  establishments: SplEstablishment[];
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  // Narrative sections are prose with mixed markup; we never need them parsed.
  stopNodes: ["*.text", "*.title", "*.excerpt"],
  parseTagValue: false,
  trimValues: true,
});

type Node = Record<string, unknown>;

function arr<T = Node>(v: unknown): T[] {
  if (v === undefined || v === null) return [];
  return (Array.isArray(v) ? v : [v]) as T[];
}

function text(v: unknown): string | null {
  if (typeof v === "string") return v.trim() || null;
  if (typeof v === "number") return String(v);
  if (v && typeof v === "object" && "#text" in (v as Node)) return text((v as Node)["#text"]);
  return null;
}

function attr(node: unknown, name: string): string | null {
  if (!node || typeof node !== "object") return null;
  const v = (node as Node)[`@_${name}`];
  return typeof v === "string" ? v : typeof v === "number" ? String(v) : null;
}

function stripZeros(id: string): string {
  const t = id.trim().replace(/^0+/, "");
  return t === "" ? "0" : t;
}

/** The <id> of an organization if it is a D-U-N-S number. */
function dunsOf(org: Node): string | null {
  for (const id of arr(org["id"])) {
    if (attr(id, "root") === DUNS_OID) {
      const ext = attr(id, "extension");
      if (ext) return stripZeros(ext);
    }
  }
  return null;
}

function uniiOf(sub: Node): string | null {
  for (const c of arr(sub["code"])) {
    if (attr(c, "codeSystem") === UNII_OID) return attr(c, "code");
  }
  return null;
}

/** Walk the author tree collecting establishments (orgs whose entity has <performance>). */
function collectEstablishments(node: unknown, out: Map<string, SplEstablishment>): void {
  if (Array.isArray(node)) {
    for (const n of node) collectEstablishments(n, out);
    return;
  }
  if (!node || typeof node !== "object") return;
  const n = node as Node;
  // An assignedEntity with performance children is an establishment.
  const perf = arr(n["performance"]);
  const org = n["assignedOrganization"] as Node | undefined;
  if (perf.length > 0 && org && typeof org === "object") {
    const duns = dunsOf(org);
    const name = text(org["name"]);
    if (duns && name) {
      const ops = new Set<string>(out.get(duns)?.operations ?? []);
      for (const p of perf) {
        const act = (p as Node)["actDefinition"] as Node | undefined;
        const op = act ? attr(act["code"], "displayName") : null;
        if (op) ops.add(op.trim().toUpperCase());
      }
      out.set(duns, { duns, name, operations: [...ops].sort() });
    }
  }
  for (const [k, v] of Object.entries(n)) {
    if (k.startsWith("@_") || k === "performance") continue;
    if (typeof v === "object") collectEstablishments(v, out);
  }
}

function parseProductNode(p: Node): SplProduct | null {
  const ings = arr(p["ingredient"]);
  if (ings.length === 0) return null;
  const actives: SplActive[] = [];
  const inactives: SplIngredient[] = [];
  for (const ing of ings) {
    const cls = attr(ing, "classCode") ?? "";
    const sub = ing["ingredientSubstance"] as Node | undefined;
    if (!sub) continue;
    const name = text(sub["name"]);
    if (!name) continue;
    const unii = uniiOf(sub);
    if (ACTIVE_CLASSES.has(cls)) {
      const am = (sub["activeMoiety"] as Node | undefined)?.["activeMoiety"];
      const moietyNode = arr(am)[0];
      actives.push({
        name,
        unii,
        moiety: moietyNode ? text(moietyNode["name"]) : null,
        moietyUnii: moietyNode ? uniiOf(moietyNode) : null,
      });
    } else if (cls === "IACT") {
      inactives.push({ name, unii });
    }
  }
  const code = p["code"];
  return {
    ndc: attr(arr(code)[0], "code"),
    name: text(p["name"]),
    form: attr(arr(p["formCode"])[0], "displayName"),
    actives,
    inactives,
  };
}

/** Find every product node (an object with <ingredient> children) under the body. */
function collectProducts(node: unknown, out: SplProduct[]): void {
  if (Array.isArray(node)) {
    for (const n of node) collectProducts(n, out);
    return;
  }
  if (!node || typeof node !== "object") return;
  const n = node as Node;
  if ("ingredient" in n) {
    const prod = parseProductNode(n);
    if (prod) out.push(prod);
  }
  for (const [k, v] of Object.entries(n)) {
    if (k.startsWith("@_") || k === "ingredient") continue;
    if (typeof v === "object") collectProducts(v, out);
  }
}

export function parseSpl(xml: string): SplRecord | null {
  let doc: Node;
  try {
    doc = (parser.parse(xml) as Node)["document"] as Node;
  } catch {
    return null;
  }
  if (!doc) return null;
  const setid = attr(doc["setId"], "root");
  if (!setid) return null;
  const version = Number(attr(doc["versionNumber"], "value"));
  const effective = attr(doc["effectiveTime"], "value");
  const docType = attr(arr(doc["code"])[0], "displayName");

  const author = arr(doc["author"])[0];
  const repOrg = (author?.["assignedEntity"] as Node | undefined)?.["representedOrganization"] as
    | Node
    | undefined;
  const labeler = repOrg
    ? { name: text(repOrg["name"]) ?? "", duns: dunsOf(repOrg) }
    : null;

  const estab = new Map<string, SplEstablishment>();
  if (repOrg) collectEstablishments(repOrg, estab);

  const products: SplProduct[] = [];
  collectProducts(doc["component"], products);

  return {
    setid,
    version: Number.isFinite(version) ? version : null,
    effective: effective ? effective.slice(0, 8) : null,
    docType: docType ? docType.toUpperCase() : null,
    labeler,
    products,
    establishments: [...estab.values()],
  };
}
