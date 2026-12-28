import { flatClosest, flatParent } from "../tree/flat-tree";

const MENU_ROLES = [
  "navigation",
  "banner",
  "contentinfo",
  "complementary",
  "menu",
  "menubar",
  "toolbar",
  "tablist",
  "search",
  "dialog",
  "button",
  "tab",
  "menuitem",
  "doc-endnotes",
  "doc-footnote",
  "doc-bibliography",
];

const MEDIAWIKI_MENU_SELECTORS = ["ol.references", ".reflist", ".mw-references-wrap", ".navbox"];

export const MENU_SELECTOR = [
  "nav",
  "aside",
  "menu",
  "dialog",
  "button",
  "label",
  "select",
  ...MENU_ROLES.map((role) => `[role~="${role}"]`),
  ...MEDIAWIKI_MENU_SELECTORS,
].join(", ");

const PAGE_BAND_SELECTOR = "header, footer";

const SECTIONING_SELECTOR = 'main, article, section, [role~="main"]';

function isInPageBand(el: Element): boolean {
  for (let band = flatClosest(el, PAGE_BAND_SELECTOR); band; ) {
    const outer = flatParent(band);

    if (!outer || !flatClosest(outer, SECTIONING_SELECTOR)) return true;

    band = flatClosest(outer, PAGE_BAND_SELECTOR);
  }

  return false;
}

export function isInMenu(el: Element): boolean {
  return flatClosest(el, MENU_SELECTOR) !== null || isInPageBand(el);
}
