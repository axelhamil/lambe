import { Result } from "@lambe/kernel/result";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { ServerDraft } from "../../domain/server";
import type { OriginDenied, ServerAccess } from "../ports/server-access";
import type { ConnectionCheck, ConnectionReport } from "../services/connection-check";

export type TestedConnection = Result<ConnectionReport, OriginDenied | ProviderError>;

export class TestConnectionUseCase {
  public constructor(
    private readonly access: Pick<ServerAccess, "open">,
    private readonly connection: ConnectionCheck,
  ) {}

  public async execute(draft: ServerDraft): Promise<TestedConnection> {
    const opened = await this.access.open(draft.baseUrl);

    if (opened.isFailure) return Result.fail(opened.getError());

    return this.connection.check(draft);
  }
}
