// RDKit draws every bond and atom label as a <path> with its full style
// written out, in pure screen colours, on a white box. This keeps the drawing
// exactly as drawn but shares each style through a class, drops the box so the
// structure sits on any background, and redraws the element colours in the
// site's inks (same hue families, so the usual colour meanings hold).

/** RDKit's element colours → site inks. */
export const INK: Record<string, string> = {
  "#000000": "#18212b", // carbon and bonds
  "#FF0000": "#b42d2d", // oxygen
  "#0000FF": "#2343b0", // nitrogen
  "#CCCC00": "#8f7a00", // sulfur
  "#00CC00": "#1f7a4d", // chlorine
  "#33CCCC": "#1d7f86", // fluorine
  "#FF7F00": "#b0561c", // phosphorus
  "#7F4C19": "#7a3e1d", // bromine
  "#A01EEF": "#6b3d8f", // iodine
};

const DEFAULTS = new Set(["stroke-linecap:butt", "stroke-linejoin:miter", "stroke-opacity:1", "fill-opacity:1", "opacity:1", "opacity:1.0"]);

const attr = (tag: string, name: string) => tag.match(new RegExp(`\\b${name}='([^']*)'`))?.[1];

function tidyStyle(style: string): string {
  return style
    .split(";")
    .map((p) => p.trim())
    .filter((p) => p && !DEFAULTS.has(p))
    .map((p) => p.replace(/#[0-9A-Fa-f]{6}/g, (hex) => INK[hex.toUpperCase()] ?? hex).replace(/^(stroke-width:[\d.]+?)\.0px$/, "$1px"))
    .join(";");
}

/** Shorter path data, same shape: drop ".0" and the spaces around commands. */
function tidyPath(d: string): string {
  return d
    .replace(/(\d)\.0(?!\d)/g, "$1")
    .replace(/\s*([MLHVCSQTAZmlhvcsqtaz])\s*/g, "$1")
    .replace(/\s*,\s*/g, ",")
    .replace(/\s+/g, " ")
    .trim();
}

export function tidySvg(raw: string): string {
  const open = raw.match(/<svg\b[^>]*>/)?.[0];
  if (!open) throw new Error("not an SVG");
  const viewBox = attr(open, "viewBox") ?? "0 0 280 200";
  const [, , w, h] = viewBox.split(/\s+/);
  const classes = new Map<string, string>();
  const paths: string[] = [];
  for (const [tag] of raw.matchAll(/<path\b[^>]*\/>/g)) {
    const d = attr(tag, "d");
    if (!d) continue;
    // Atom labels carry their colour as a fill attribute rather than a style.
    const fill = attr(tag, "fill");
    const style = tidyStyle(`${attr(tag, "style") ?? ""};${fill ? `fill:${fill}` : ""}`);
    let cls = classes.get(style);
    if (!cls) classes.set(style, (cls = `c${classes.size}`));
    paths.push(`<path class='${cls}' d='${tidyPath(d)}'/>`);
  }
  const css = [...classes].map(([style, cls]) => `.${cls}{${style}}`).join("");
  return `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='${viewBox}'><style>${css}</style>${paths.join("")}</svg>\n`;
}
