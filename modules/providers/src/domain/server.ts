import { webOriginOf } from "@lambe/translation/domain/web/web-url";

export type ServerKind = "ollama" | "openai-compatible";

export interface Server {
  kind: ServerKind;
  baseUrl: string;
  model: string;
}

export interface ServerDraft extends Server {
  apiKey: string;
}

export function serverOf({ kind, baseUrl, model }: Server): Server {
  return { kind, baseUrl: baseUrl.trim(), model: model.trim() };
}

export function withBaseUrl(
  draft: ServerDraft,
  baseUrl: string,
  savedBaseUrl: string,
): ServerDraft {
  const savedOrigin = webOriginOf(savedBaseUrl).toUndefined();
  const isSavedServer = webOriginOf(baseUrl)
    .filter((origin) => origin === savedOrigin)
    .isSome();

  return { ...draft, baseUrl, apiKey: isSavedServer ? draft.apiKey : "" };
}
