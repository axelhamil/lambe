import { isAnchoredPath, isDottedPath, isUrl } from "@lambe/translation/domain/text/address-text";
import { isFieldMirror, isInFieldMirror } from "./field-mirror";
import { flatClosest, flatParent } from "./flat-tree";

const EXCLUDED_TAGS = new Set([
  "script",
  "style",
  "noscript",
  "pre",
  "code",
  "kbd",
  "samp",
  "var",
  "textarea",
  "input",
  "select",
  "svg",
  "math",
]);

const SCREEN_READER_ONLY_SELECTOR = ".sr-only, .visually-hidden, .screen-reader-text";

const MEDIAWIKI_EXCLUDED_SELECTOR = ".mw-editsection";

const EXCLUDED_ATTRIBUTES_SELECTOR = `[contenteditable], [translate="no"], .notranslate, ${SCREEN_READER_ONLY_SELECTOR}, ${MEDIAWIKI_EXCLUDED_SELECTOR}`;

export const EXCLUDED_SELECTOR = `${[...EXCLUDED_TAGS].join(", ")}, ${EXCLUDED_ATTRIBUTES_SELECTOR}`;

const COMMENT_PERMEABLE_TAGS = new Set(["pre", "code"]);

export const HARD_EXCLUDED_SELECTOR = `${[...EXCLUDED_TAGS]
  .filter((tag) => !COMMENT_PERMEABLE_TAGS.has(tag))
  .join(", ")}, [contenteditable]`;

const PROTECTED_INLINE_TAGS = new Set([
  "code",
  "kbd",
  "samp",
  "var",
  "img",
  "br",
  "wbr",
  "svg",
  "math",
  "picture",
  "video",
  "audio",
  "canvas",
  "iframe",
  "object",
  "embed",
  "template",
]);

function endsTheHrefPath(anchor: Element, text: string): boolean {
  const href = anchor.getAttribute("href") ?? "";

  if (!text.includes("/") || !URL.canParse(href)) return false;

  return new URL(href).pathname.replace(/\/$/, "").endsWith(`/${text}`);
}

function looksLikeUrlOrPath(anchor: Element, text: string): boolean {
  if (isUrl(text) || isAnchoredPath(text) || isDottedPath(text)) return true;

  return endsTheHrefPath(anchor, text);
}

const CITATION_MARK = /^\[[^[\]]{1,8}\]$/;

function isCitation(el: Element): boolean {
  if (el.localName !== "sup") return false;

  return el.classList.contains("reference") || CITATION_MARK.test((el.textContent ?? "").trim());
}

const atMostAPixel = (length: string): boolean => Number.parseFloat(length) <= 1;

function clipsToNothing(clip: string): boolean {
  const [top = Number.NaN, right = Number.NaN, bottom = Number.NaN, left = Number.NaN] =
    /^rect\((.*)\)$/
      .exec(clip.trim())?.[1]
      ?.split(/[\s,]+/)
      .map((edge) => Number.parseFloat(edge)) ?? [];

  return right <= left || bottom <= top;
}

function isScreenReaderOnly(el: Element): boolean {
  const style = el.ownerDocument.defaultView?.getComputedStyle(el);

  if (!style || (style.position !== "absolute" && style.position !== "fixed")) return false;

  if (clipsToNothing(style.clip) || /^inset\(\s*50%/.test(style.clipPath)) return true;

  return (
    (style.overflow === "hidden" || style.overflow === "clip") &&
    atMostAPixel(style.width) &&
    atMostAPixel(style.height)
  );
}

export function isExcluded(el: Element): boolean {
  if (EXCLUDED_TAGS.has(el.localName)) return true;

  return el.matches(EXCLUDED_ATTRIBUTES_SELECTOR) || isFieldMirror(el) || isScreenReaderOnly(el);
}

export function isInsideExcluded(el: Element): boolean {
  return flatClosest(el, EXCLUDED_SELECTOR) !== null || isInFieldMirror(el);
}

export function isProtectedField(field: Element): boolean {
  if (field.matches(EXCLUDED_ATTRIBUTES_SELECTOR)) return true;

  const around = flatParent(field);

  return around !== null && isInsideExcluded(around);
}

export function isProtectedInline(el: Element): boolean {
  if (PROTECTED_INLINE_TAGS.has(el.localName) || isCitation(el)) return true;

  if (el.localName !== "a") return false;

  return looksLikeUrlOrPath(el, (el.textContent ?? "").trim());
}

export const isKept = (el: Element): boolean => isExcluded(el) || isProtectedInline(el);
