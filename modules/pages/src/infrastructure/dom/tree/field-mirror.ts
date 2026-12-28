import { hasLetters } from "@lambe/translation/domain/text/letters";
import { flatClosest, flatParent, openRootOf } from "./flat-tree";

const HIDDEN_COPY_SELECTOR = '[aria-hidden="true"]';

const TYPED_FIELD_SELECTOR =
  'textarea, input:not([type]), input[type="text"], input[type="search"], input[type="email"], input[type="url"], input[type="tel"]';

const FIELD_REACH = 3;

const found = new WeakSet<Element>();

const compact = (text: string): string => text.replace(/\s+/gu, "");

const outerOf = (el: Element): Element | null => el.parentElement ?? flatParent(el);

function fieldsIn(tree: Element | ShadowRoot): Element[] {
  const near = [...tree.children].flatMap((child) => [child, ...child.children]);
  const roots = near.flatMap((el) => openRootOf(el) ?? []);

  return [...tree.querySelectorAll(TYPED_FIELD_SELECTOR), ...roots.flatMap(fieldsIn)];
}

function fieldsOf(around: Element): Element[] {
  const root = openRootOf(around);

  return [...fieldsIn(around), ...(root ? fieldsIn(root) : [])];
}

function fieldsAround(el: Element): Element[] {
  let around = outerOf(el);

  for (let level = 0; around && level < FIELD_REACH; level += 1) {
    const fields = fieldsOf(around);

    if (fields.length > 0) return fields;

    around = outerOf(around);
  }

  return [];
}

function typedIn(field: Element): string {
  const isField = field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement;

  return isField ? compact(field.value) : "";
}

function isCopy(shown: string, typed: string): boolean {
  const [short, long] = shown.length < typed.length ? [shown, typed] : [typed, shown];

  return short.length * 2 >= long.length && long.startsWith(short);
}

export function isFieldMirror(el: Element): boolean {
  if (!el.matches(HIDDEN_COPY_SELECTOR)) return false;

  if (found.has(el)) return true;

  const shown = compact(el.textContent ?? "");

  if (!hasLetters(shown)) return false;

  const mirrors = fieldsAround(el).some((field) => isCopy(shown, typedIn(field)));

  if (mirrors) found.add(el);

  return mirrors;
}

export function isInFieldMirror(el: Element): boolean {
  const hidden = flatClosest(el, HIDDEN_COPY_SELECTOR);

  if (!hidden) return false;

  if (isFieldMirror(hidden)) return true;

  const around = flatParent(hidden);

  return around !== null && isInFieldMirror(around);
}
