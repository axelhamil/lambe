import type { TranslatedRole } from "../../../domain/block/block";
import { findMainRegion, textLengthOf } from "./main-region";
import { isInMenu } from "./menu-selector";

const MAIN_SELECTOR = 'main, [role~="main"]';

const ARTICLE_SELECTOR =
  'article, [role~="article"], .markdown-body, [itemprop~="text"], [itemprop~="articleBody"]';

const INTERACTIVE_SELECTOR = "a, button";

type MainText =
  | { kind: "landmarks"; articlesHoldIt: boolean }
  | { kind: "region"; region: Element }
  | { kind: "unknown" };

export const holds = (root: ParentNode, selector: string): boolean =>
  (root instanceof Element && root.matches(selector)) || root.querySelector(selector) !== null;

const articlesIn = (root: ParentNode): number =>
  root.querySelectorAll(ARTICLE_SELECTOR).length +
  (root instanceof Element && root.matches(ARTICLE_SELECTOR) ? 1 : 0);

function articlesHoldMostText(doc: Document): boolean {
  const all = [...doc.querySelectorAll("p")];
  const paragraphs = holds(doc, MAIN_SELECTOR)
    ? all.filter((el) => el.closest(MAIN_SELECTOR))
    : all;
  const inArticles = paragraphs.filter((el) => el.closest(ARTICLE_SELECTOR));

  return inArticles.length > 0 && textLengthOf(inArticles) * 2 >= textLengthOf(paragraphs);
}

function mainTextOf(doc: Document): MainText {
  const articlesHoldIt = articlesHoldMostText(doc);

  if (articlesHoldIt || holds(doc, MAIN_SELECTOR)) return { kind: "landmarks", articlesHoldIt };

  const region = findMainRegion(doc);

  return region ? { kind: "region", region } : { kind: "unknown" };
}

function onlyInteractive(texts: Text[]): boolean {
  return (
    texts.length > 0 && texts.every((text) => text.parentElement?.closest(INTERACTIVE_SELECTOR))
  );
}

function isWithin(el: Element, matches: (el: Element) => boolean): boolean {
  if (matches(el)) return true;

  const root = el.getRootNode();

  return root instanceof ShadowRoot && isWithin(root.host, matches);
}

export class GeneralRoles {
  private mainText: MainText;
  private articles: number;
  private articlesWhenRead: number;

  public constructor(private readonly doc: Document) {
    this.mainText = mainTextOf(doc);
    this.articles = articlesIn(doc);
    this.articlesWhenRead = this.articles;
  }

  public learn(root: ParentNode): void {
    if (this.mainText.kind === "landmarks") return;

    const added = articlesIn(root);

    this.articles += added;

    if (holds(root, MAIN_SELECTOR) || (added > 0 && this.hasTwiceTheArticles())) this.readPage();
  }

  private hasTwiceTheArticles(): boolean {
    return this.articles >= this.articlesWhenRead * 2;
  }

  private readPage(): void {
    this.mainText = mainTextOf(this.doc);
    this.articles = Math.max(this.articles, articlesIn(this.doc));
    this.articlesWhenRead = this.articles;
  }

  public roleOf(el: Element, texts: Text[]): TranslatedRole {
    if (isInMenu(el)) return "menu";

    if (isWithin(el, (inner) => inner.closest(ARTICLE_SELECTOR) !== null)) return "main";

    if (onlyInteractive(texts)) return "menu";

    return this.isMain(el) ? "main" : "side";
  }

  private isMain(el: Element): boolean {
    const { mainText } = this;

    if (el.closest("h1")) return true;

    if (mainText.kind === "landmarks")
      return (
        (!mainText.articlesHoldIt || el.closest("p") !== null) &&
        isWithin(el, (inner) => inner.closest(MAIN_SELECTOR) !== null)
      );

    if (mainText.kind === "region" && mainText.region.isConnected) {
      const { region } = mainText;

      return isWithin(el, (inner) => region.contains(inner));
    }

    return true;
  }
}
