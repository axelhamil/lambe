import { svgElement } from "./svg-element";

export function crossIcon(doc: Document): SVGElement {
  const icon = svgElement(doc, "svg", { viewBox: "0 0 16 16", "aria-hidden": "true" });

  icon.append(svgElement(doc, "path", { d: "M4 4l8 8M12 4l-8 8" }));

  return icon;
}
