import type { Server, ServerDraft, ServerKind } from "@lambe/providers/domain/server";
import { defaultSettings } from "@lambe/settings/domain/settings";

const OLLAMA_DEFAULTS = defaultSettings("en").provider;

const DEFAULT_BASE_URL: Record<ServerKind, string> = {
  ollama: OLLAMA_DEFAULTS.baseUrl,
  "openai-compatible": "http://localhost:1234/v1",
};

const DEFAULT_MODEL: Record<ServerKind, string> = {
  ollama: OLLAMA_DEFAULTS.model,
  "openai-compatible": "",
};

export function draftOf({ kind, baseUrl, model }: Server): ServerDraft {
  return { kind, baseUrl, model, apiKey: "" };
}

export function switchKind(draft: ServerDraft, kind: ServerKind): ServerDraft {
  if (draft.kind === kind) return draft;

  return { kind, baseUrl: DEFAULT_BASE_URL[kind], model: DEFAULT_MODEL[kind], apiKey: "" };
}
