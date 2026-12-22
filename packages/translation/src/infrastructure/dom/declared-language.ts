import { Option } from "@lambe/kernel/option";
import { LanguageCode } from "../../domain/language/value-objects/language-code.vo";
import { closestAround, flatClosest } from "./flat-tree";

const WHOLE_PAGE_SELECTOR = "html, body, body > div, main, [role=main]";

const LETTER = /\p{L}/u;

export function languageOf(element: Element): Option<LanguageCode> {
  return LanguageCode.create(element.getAttribute("lang")?.trim() ?? "").match({
    ok: (code) => Option.some(code),
    fail: () => Option.none(),
  });
}

function declaringElement(texts: Text[]): Element | undefined {
  const [first, ...others] = texts
    .filter((text) => LETTER.test(text.data))
    .map((text) => closestAround(text, "[lang]"));

  return first && others.every((element) => element === first) ? first : undefined;
}

export const declaredLanguageOf = (texts: Text[]): Option<LanguageCode> =>
  ownLanguageOf(declaringElement(texts));

export const declaredLanguageAt = (element: Element): Option<LanguageCode> =>
  ownLanguageOf(flatClosest(element, "[lang]"));

function ownLanguageOf(element: Element | null | undefined): Option<LanguageCode> {
  if (!element || element.matches(WHOLE_PAGE_SELECTOR)) return Option.none();

  const page = languageOf(element.ownerDocument.documentElement);

  return languageOf(element).filter(
    (language) => !page.map((code) => code.sharesPrimarySubtagWith(language)).unwrapOr(false),
  );
}
