import { readFileSync } from "node:fs";

const FIXTURES = new URL("../../../fixtures/", import.meta.url);

export const readFixture = (name: string): string => readFileSync(new URL(name, FIXTURES), "utf8");

export const fixtureDocument = (name: string): Document =>
  new DOMParser().parseFromString(readFixture(name), "text/html");

export function openFixture(name: string): void {
  document.body.innerHTML = fixtureDocument(name).body.innerHTML;
}

export function element(selector: string): HTMLElement {
  const found = document.querySelector(selector);

  if (!(found instanceof HTMLElement)) throw new Error(`the page lacks ${selector}`);

  return found;
}
