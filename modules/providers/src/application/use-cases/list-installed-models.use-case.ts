import { Option } from "@lambe/kernel/option";
import type { SavedServer } from "../ports/saved-server";
import type { ServerConnector } from "../ports/server-connector";

const LIST_TIMEOUT_MS = 3000;

export class ListInstalledModelsUseCase {
  public constructor(
    private readonly saved: Pick<SavedServer, "current">,
    private readonly servers: ServerConnector,
  ) {}

  public async execute(): Promise<Option<string[]>> {
    const { kind, baseUrl, model } = await this.saved.current();
    const server = this.servers.connect({ kind, baseUrl, model, apiKey: "" }, LIST_TIMEOUT_MS);

    const listed = await server.listModels();

    return listed.isSuccess ? Option.some(listed.getValue()) : Option.none();
  }
}
