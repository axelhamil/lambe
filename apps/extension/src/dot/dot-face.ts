import { GLYPH_PATH } from "../brand/glyph-path";
import { svgElement } from "../brand/svg-element";

const CENTER = { cx: "18", cy: "18" };
const RING = { ...CENTER, r: "13.75", pathLength: "100" };
const GLYPH_BOX = { x: "12", y: "12", width: "12", height: "12", viewBox: "1.7 15.6 30 30" };

export function createFace(doc: Document): SVGElement {
  const face = svgElement(doc, "svg", {
    class: "face",
    viewBox: "0 0 36 36",
    "aria-hidden": "true",
  });
  const glyph = svgElement(doc, "svg", { class: "glyph", ...GLYPH_BOX });

  glyph.append(svgElement(doc, "path", { d: GLYPH_PATH }));
  face.append(
    svgElement(doc, "circle", { class: "ground", ...CENTER, r: "13" }),
    svgElement(doc, "circle", { class: "track", ...RING }),
    svgElement(doc, "circle", { class: "ring", ...RING, transform: "rotate(-90 18 18)" }),
    svgElement(doc, "circle", { class: "plate", ...CENTER, r: "11" }),
    glyph,
    svgElement(doc, "path", { class: "alert", d: "M18 12.5v6.5M18 23.2v.1" }),
    svgElement(doc, "path", { class: "slash", d: "M10.5 10.5l15 15" }),
  );

  return face;
}
