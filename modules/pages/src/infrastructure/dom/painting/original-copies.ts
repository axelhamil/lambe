import type { Option } from "@lambe/kernel/option";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { cleanText } from "@lambe/translation/domain/text/clean-text";
import { markLanguage, statedLanguageAt, unmarkLanguage } from "../brief/declared-language";
import { holdsBlocks } from "../reading/block-boundaries";
import type { ReadBlock } from "../reading/read-block";
import { flatClosest } from "../tree/flat-tree";
import { COPY_TAG, fillWithOriginal } from "./original-copy";
import type { Layout } from "./page-layout";

export interface ShownTranslation {
  read: ReadBlock;
  original: Layout;
  translated: Layout;
}

export interface OriginalCopiesDeps {
  window: Window;
  nextFrame(callback: () => void): void;
  shown(key: string): ShownTranslation | undefined;
  mutate(change: () => void): void;
}

interface Copy {
  element: HTMLElement;
  container: HTMLElement;
}

const TEXT_SELECTOR = "p, h1, h2, h3, h4, h5, h6, li, dt, dd, blockquote";

const LONG_TEXT_SELECTOR = "div, section, article";

const LONG_TEXT = 80;

const SINGLE_TEXT_SELECTOR = [
  "[aria-live]:not([aria-live=off])",
  "[role=alert]",
  "[role=log]",
  "[role=status]",
  "[role=button]",
  "button",
  "label",
  "output",
  "summary",
].join(", ");

const FLOWING = new Set(["block", "flow-root", "list-item"]);

const NARROWEST = 200;

const COPIES_A_FRAME = 60;

const COPY_STYLE = {
  display: "block",
  opacity: "0.8",
  "margin-block-end": "0.3em",
};

const textOf = ({ data }: Layout): string => cleanText([...data.values()].join(""));

function translatedTextOf({ original, translated }: ShownTranslation): string {
  return textOf({
    ...translated,
    data: new Map([...original.data, ...translated.data]),
  });
}

function isRunningText(container: Element, text: string): boolean {
  if (container.matches(TEXT_SELECTOR)) return true;

  return container.matches(LONG_TEXT_SELECTOR) && text.length >= LONG_TEXT;
}

function styled(element: HTMLElement): HTMLElement {
  for (const [name, value] of Object.entries(COPY_STYLE)) element.style.setProperty(name, value);

  return element;
}

function firstShown(container: Node, { original, translated }: ShownTranslation): Node | null {
  const members = new Set(
    [original, translated].flatMap(({ arrangements }) => arrangements[0]?.nodes ?? []),
  );

  return [...container.childNodes].find((node) => members.has(node)) ?? null;
}

export class OriginalCopies {
  private readonly copies = new Map<string, Copy>();
  private readonly waiting = new Set<string>();
  private language: LanguageCode | undefined;
  private scheduled = false;

  public constructor(private readonly deps: OriginalCopiesDeps) {}

  public speak(translation: Option<LanguageCode>): void {
    this.language = translation.toUndefined();
  }

  public add(keys: Iterable<string>): void {
    if (!this.language) return;

    for (const key of keys) if (!this.copies.get(key)?.element.isConnected) this.waiting.add(key);

    this.schedule();
  }

  public of(key: string): Element | undefined {
    const element = this.copies.get(key)?.element;

    return element?.isConnected ? element : undefined;
  }

  public remove(key: string): void {
    const copy = this.copies.get(key);

    this.waiting.delete(key);
    this.copies.delete(key);

    if (!copy) return;

    copy.element.remove();
    unmarkLanguage(copy.container);
  }

  public clear(): void {
    this.waiting.clear();

    for (const key of [...this.copies.keys()]) this.remove(key);
  }

  private schedule(): void {
    if (this.scheduled || this.waiting.size === 0) return;

    this.scheduled = true;
    this.deps.nextFrame(() => this.flush());
  }

  private flush(): void {
    this.scheduled = false;

    const keys = [...this.waiting].slice(0, COPIES_A_FRAME);
    const ready = keys.flatMap((key) => this.prepare(key) ?? []);

    for (const key of keys) this.waiting.delete(key);

    this.deps.mutate(() => {
      for (const place of ready) place();
    });
    this.schedule();
  }

  private prepare(key: string): (() => void) | undefined {
    const shown = this.deps.shown(key);
    const container = shown?.original.arrangements[0]?.parent;

    if (!shown || !(container instanceof HTMLElement) || !this.fits(container, shown))
      return undefined;

    const element = styled(container.ownerDocument.createElement(COPY_TAG));

    element.lang = statedLanguageAt(container);

    if (container.dir === "auto") element.dir = "auto";

    fillWithOriginal(element, shown.original);

    return () => {
      this.remove(key);
      this.copies.set(key, { element, container });
      container.insertBefore(element, firstShown(container, shown));

      if (this.language && ![...container.children].some(holdsBlocks))
        markLanguage(container, this.language);
    };
  }

  private fits(container: HTMLElement, shown: ShownTranslation): boolean {
    const { block, commentAffixes } = shown.read;
    const text = textOf(shown.original);

    if (block.role !== "main" || commentAffixes.size > 0) return false;

    if (!isRunningText(container, text) || text === translatedTextOf(shown)) return false;

    if (flatClosest(container, SINGLE_TEXT_SELECTOR)) return false;

    return this.hasRoom(container);
  }

  private hasRoom(container: HTMLElement): boolean {
    const style = this.deps.window.getComputedStyle(container);
    const clamp = style.getPropertyValue("-webkit-line-clamp") || "none";

    if (!FLOWING.has(style.display) || style.whiteSpace === "nowrap" || clamp !== "none")
      return false;

    return !(Number.parseFloat(style.width) < NARROWEST);
  }
}
