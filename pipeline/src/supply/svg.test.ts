import { describe, expect, it } from "vitest";
import { tidySvg } from "./svg";

// The shape of RDKit's get_svg output, cut down to three paths.
const RAW = `<?xml version='1.0' encoding='iso-8859-1'?>
<svg version='1.1' baseProfile='full'
              xmlns='http://www.w3.org/2000/svg'
                      xmlns:rdkit='http://www.rdkit.org/xml'
                      xmlns:xlink='http://www.w3.org/1999/xlink'
                  xml:space='preserve'
width='280px' height='200px' viewBox='0 0 280 200'>
<!-- END OF HEADER -->
<rect style='opacity:1.0;fill:#FFFFFF;stroke:none' width='280.0' height='200.0' x='0.0' y='0.0'> </rect>
<path class='bond-0 atom-0 atom-1' d='M 28.0,176.3 L 37.8,167.2' style='fill:none;fill-rule:evenodd;stroke:#000000;stroke-width:2.0px;stroke-linecap:butt;stroke-linejoin:miter;stroke-opacity:1' />
<path class='bond-0 atom-0 atom-1' d='M 37.8,167.2 L 47.6,158.1' style='fill:none;fill-rule:evenodd;stroke:#0000FF;stroke-width:2.0px;stroke-linecap:butt;stroke-linejoin:miter;stroke-opacity:1' />
<path class='bond-1 atom-1 atom-2' d='M 56.9,155.2 L 70.4,159.4' style='fill:none;fill-rule:evenodd;stroke:#000000;stroke-width:2.0px;stroke-linecap:butt;stroke-linejoin:miter;stroke-opacity:1' />
<path class='atom-1' d='M 50.2 149.1
L 53.2 154.0
Q 53.5 154.5, 54.0 155.4
L 50.2 149.1
' fill='#0000FF'/>
</svg>
`;

describe("tidySvg", () => {
  const out = tidySvg(RAW);

  it("keeps every path, in order, with the same coordinates", () => {
    expect(out.match(/<path /g)).toHaveLength(4);
    expect(out).toContain("d='M28,176.3L37.8,167.2'");
    expect(out.indexOf("M28,176.3")).toBeLessThan(out.indexOf("M56.9,155.2"));
  });

  it("shares identical styles through one class and recolours into site inks", () => {
    expect(out).toContain(".c0{fill:none;fill-rule:evenodd;stroke:#18212b;stroke-width:2px}");
    expect(out).toContain(".c1{fill:none;fill-rule:evenodd;stroke:#2343b0;stroke-width:2px}");
    expect(out.match(/class='c0'/g)).toHaveLength(2);
    expect(out).not.toMatch(/#000000|#0000FF/);
  });

  it("keeps the colour of atom labels, which RDKit gives as a fill attribute", () => {
    expect(out).toContain(".c2{fill:#2343b0}");
    expect(out).toContain("<path class='c2' d='M50.2 149.1L53.2 154Q53.5 154.5,54 155.4L50.2 149.1'/>");
  });

  it("drops the white box and the XML header but keeps the size", () => {
    expect(out).not.toContain("<rect");
    expect(out).not.toContain("FFFFFF");
    expect(out.startsWith("<svg xmlns='http://www.w3.org/2000/svg' width='280' height='200' viewBox='0 0 280 200'>")).toBe(true);
    expect(out.length).toBeLessThan(RAW.length / 2);
  });
});
