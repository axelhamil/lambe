import type { ModelCatalog } from "@lambe/translation/application/ports/model-catalog";
import type { TranslationProvider } from "@lambe/translation/application/ports/translation-provider";
import type { ServerDraft } from "../../domain/server";

export type ConnectedServer = ModelCatalog & TranslationProvider;

export interface ServerConnector {
  connect(server: ServerDraft, timeoutMs: number): ConnectedServer;
}
