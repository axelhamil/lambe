import { fixtureDocument } from "@lambe/translation/infrastructure/testing/fixture-page";

export type Scope = Record<string, unknown>;

export function scriptedFixture(name: string): { doc: Document; scope: Scope } {
  const doc = fixtureDocument(name);
  const scope: Scope = {};

  for (const script of doc.querySelectorAll("script")) {
    new Function("window", "document", "NodeFilter", script.textContent ?? "")(
      scope,
      doc,
      NodeFilter,
    );
  }

  return { doc, scope };
}
