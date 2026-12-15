// Countries are grouped into four regions plus "Other" for color. Labels always
// name the country; the color only groups it. Palette checked with the dataviz
// validator (CVD and normal-vision separation pass; marigold is low contrast, so
// every colored mark has a text label beside it).

export type Region = "US" | "India" | "China" | "Europe" | "Other";

export const REGIONS: Region[] = ["US", "India", "China", "Europe", "Other"];

export const REGION_COLOR: Record<Region, string> = {
  US: "#2f78a8",
  India: "#d99a1e",
  China: "#8b4f9a",
  Europe: "#3d9a6e",
  Other: "#a4a9b0",
};

export const REGION_LABEL: Record<Region, string> = {
  US: "United States",
  India: "India",
  China: "China",
  Europe: "Europe",
  Other: "Elsewhere",
};

const EUROPE = new Set([
  // EU
  "AUT", "BEL", "BGR", "HRV", "CYP", "CZE", "DNK", "EST", "FIN", "FRA", "DEU", "GRC", "HUN", "IRL",
  "ITA", "LVA", "LTU", "LUX", "MLT", "NLD", "POL", "PRT", "ROU", "SVK", "SVN", "ESP", "SWE",
  // rest of Europe
  "GBR", "CHE", "NOR", "ISL", "LIE", "SRB", "MNE", "MKD", "ALB", "BIH", "MDA", "UKR", "BLR", "MCO", "AND", "SMR",
]);

export function regionOf(iso3: string | null | undefined): Region {
  if (!iso3) return "Other";
  if (iso3 === "USA" || iso3 === "PRI") return "US";
  if (iso3 === "IND") return "India";
  if (iso3 === "CHN") return "China";
  if (EUROPE.has(iso3)) return "Europe";
  return "Other";
}

export const regionRank = (r: Region) => REGIONS.indexOf(r);
