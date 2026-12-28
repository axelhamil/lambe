import { Option } from "@lambe/kernel/option";
import type { Result } from "@lambe/kernel/result";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { ServerDraft } from "../../domain/server";
import type { ServerAccess } from "../ports/server-access";
import type { ConnectionCheck, ConnectionReport } from "../services/connection-check";

export class LookUpModelsUseCase {
  public constructor(
    private readonly access: Pick<ServerAccess, "isOpen">,
    private readonly connection: ConnectionCheck,
  ) {}

  public async execute(
    draft: ServerDraft,
  ): Promise<Option<Result<ConnectionReport, ProviderError>>> {
    if (!(await this.access.isOpen(draft.baseUrl))) return Option.none();

    return Option.some(await this.connection.check(draft));
  }
}
