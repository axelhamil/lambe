import type { Result } from "@lambe/kernel/result";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import { listedModel } from "../../domain/listed-model";
import { type ServerDraft, serverOf } from "../../domain/server";
import type { ServerConnector } from "../ports/server-connector";

export interface ConnectionReport {
  models: string[];
  modelInstalled: boolean;
}

const CHECK_TIMEOUT_MS = 10_000;

export class ConnectionCheck {
  public constructor(private readonly servers: ServerConnector) {}

  public async check(draft: ServerDraft): Promise<Result<ConnectionReport, ProviderError>> {
    const server = serverOf(draft);
    const catalog = this.servers.connect(
      { ...server, apiKey: draft.apiKey.trim() },
      CHECK_TIMEOUT_MS,
    );
    const listed = await catalog.listModels();

    return listed.map((models) => ({
      models,
      modelInstalled: listedModel(server.kind, models, server.model).isSome(),
    }));
  }
}
