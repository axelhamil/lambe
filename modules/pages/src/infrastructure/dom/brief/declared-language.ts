import { Option } from "@lambe/kernel/option";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { hasLetters } from "@lambe/translation/domain/text/letters";
import { flatClosest, flatParent } from "../tree/flat-tree";

const WHOLE_PAGE_SELECTOR = "html, body, body > div, main, [role=main]";

const siteLanguages = new WeakMap<Element, string | null>();

export function markLanguage(element: Element, { value }: LanguageCode): void {
  if (siteLanguages.has(element)) return;

  siteLanguages.set(element, element.getAttribute("lang"));
  element.setAttribute("lang", value);
}

export function unmarkLanguage(element: Element): void {
  const own = siteLanguages.get(element);

  siteLanguages.delete(element);

  if (own === null) element.removeAttribute("lang");
  else if (own !== undefined) element.setAttribute("lang", own);
}

const siteLanguageOf = (element: Element): string =>
  siteLanguages.get(element) ?? element.getAttribute("lang") ?? "";

function closestStated(element: Element): Element | null {
  const found = flatClosest(element, "[lang]");

  if (!found || siteLanguages.get(found) !== null) return found;

  const outer = flatParent(found);

  return outer && closestStated(outer);
}

function statedAround(text: Text): Element | null {
  const parent = flatParent(text);

  return parent && closestStated(parent);
}

export function statedLanguageAt(element: Element): string {
  const stated = closestStated(element);

  return stated ? siteLanguageOf(stated) : "";
}

export function languageOf(element: Element): Option<LanguageCode> {
  return LanguageCode.create(siteLanguageOf(element).trim()).match({
    ok: (code) => Option.some(code),
    fail: () => Option.none(),
  });
}

function declaringElement(texts: Text[]): Element | undefined {
  const [first, ...others] = texts.filter((text) => hasLetters(text.data)).map(statedAround);

  return first && others.every((element) => element === first) ? first : undefined;
}

export const declaredLanguageOf = (texts: Text[]): Option<LanguageCode> =>
  ownLanguageOf(declaringElement(texts));

export const declaredLanguageAt = (element: Element): Option<LanguageCode> =>
  ownLanguageOf(closestStated(element));

function ownLanguageOf(element: Element | null | undefined): Option<LanguageCode> {
  if (!element || element.matches(WHOLE_PAGE_SELECTOR)) return Option.none();

  const page = languageOf(element.ownerDocument.documentElement);

  return languageOf(element).filter(
    (language) => !page.map((code) => code.sharesPrimarySubtagWith(language)).unwrapOr(false),
  );
}
