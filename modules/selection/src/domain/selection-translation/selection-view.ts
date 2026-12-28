import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";

export type SelectionView =
  | { kind: "translating"; text: string }
  | { kind: "translated"; text: string; untranslated: number }
  | { kind: "nothing-to-translate" }
  | { kind: "error"; error: ProviderError };
