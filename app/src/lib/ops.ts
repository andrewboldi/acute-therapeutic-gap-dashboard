// FDA operation codes from product labels, in words.
const OPS: Record<string, string> = {
  MANUFACTURE: "makes the finished drug",
  "API MANUFACTURE": "makes the active ingredient",
  STERILIZE: "sterilizes",
  "PARTICLE SIZE REDUCTION": "mills the ingredient",
  ANALYSIS: "tests",
  PACK: "packs",
  LABEL: "labels",
  DISTRIBUTE: "distributes",
};

const ORDER = Object.keys(OPS);

export function opsInWords(ops: string[]): string {
  const known = [...ops].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).map((o) => OPS[o] ?? o.toLowerCase());
  if (known.length <= 1) return cap(known.join(""));
  return cap(`${known.slice(0, -1).join(", ")} and ${known[known.length - 1]}`);
}

/** Sort key: sites that make something first. */
export function opsRank(ops: string[]): number {
  if (ops.includes("MANUFACTURE")) return 0;
  if (ops.includes("API MANUFACTURE")) return 1;
  if (ops.includes("STERILIZE") || ops.includes("PARTICLE SIZE REDUCTION")) return 2;
  if (ops.includes("PACK") || ops.includes("LABEL")) return 3;
  return 4;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
