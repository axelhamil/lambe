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
  for (let band = el.closest(PAGE_BAND_SELECTOR); band; ) {
    if (!band.parentElement?.closest(SECTIONING_SELECTOR)) return true;

    band = band.parentElement.closest(PAGE_BAND_SELECTOR);
  }

  return false;
}

export function isInMenu(el: Element): boolean {
  return el.closest(MENU_SELECTOR) !== null || isInPageBand(el);
}
