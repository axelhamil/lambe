import type { PageBrief } from "@lambe/translation/domain/contract/content-brief";
import { cleanText } from "@lambe/translation/domain/text/clean-text";
import { languageOf } from "./declared-language";

const SECTION_HEADING_LIMIT = 5;

type TextOf = (element: Element) => string;

const liveText: TextOf = (element) => element.textContent ?? "";

function headings(doc: Document, textOf: TextOf): string[] {
  const h1 = doc.querySelector("h1");
  const title = h1 === null ? "" : cleanText(textOf(h1));

  const sections: string[] = [];

  for (const heading of doc.querySelectorAll("h2, h3")) {
    if (sections.length === SECTION_HEADING_LIMIT) break;

    const text = cleanText(textOf(heading));

    if (text !== "") sections.push(text);
  }

  return title === "" ? sections : [title, ...sections];
}

export function readPageBrief(doc: Document, textOf: TextOf = liveText): PageBrief {
  return {
    kind: "page",
    host: doc.location?.host ?? "",
    url: doc.location?.href ?? "",
    title: cleanText(doc.title),
    description: cleanText(doc.querySelector('meta[name="description"]')?.getAttribute("content")),
    headings: headings(doc, textOf),
    sourceLanguage: languageOf(doc.documentElement),
  };
}
