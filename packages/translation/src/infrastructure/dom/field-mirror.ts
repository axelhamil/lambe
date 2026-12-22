import { flatClosest, flatParent } from "./flat-tree";

const HIDDEN_COPY_SELECTOR = '[aria-hidden="true"]';

const TYPED_FIELD_SELECTOR =
  'textarea, input:not([type]), input[type="text"], input[type="search"], input[type="email"], input[type="url"], input[type="tel"]';

const FIELD_REACH = 3;

const LETTER = /\p{L}/u;

const found = new WeakSet<Element>();

const compact = (text: string): string => text.replace(/\s+/gu, "");

function fieldsAround(el: Element): Element[] {
  let around = el.parentElement;

  for (let level = 0; around && level < FIELD_REACH; level += 1) {
    const fields = [...around.querySelectorAll(TYPED_FIELD_SELECTOR)];

    if (fields.length > 0) return fields;

    around = around.parentElement;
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

  if (!LETTER.test(shown)) return false;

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
