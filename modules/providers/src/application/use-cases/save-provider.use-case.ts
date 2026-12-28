import { Result } from "@lambe/kernel/result";
import { webOriginOf } from "@lambe/translation/domain/web/web-url";
import { type ServerDraft, serverOf } from "../../domain/server";
import type { SavedServer, ServerKeys, ServerNotSaved } from "../ports/saved-server";
import type { OriginDenied, ServerAccess } from "../ports/server-access";

export type SaveProviderError =
  OriginDenied | { code: "BASE_URL_INVALID" } | { code: "MODEL_REQUIRED" } | ServerNotSaved;

export type SavedProvider = Result<void, SaveProviderError>;

export interface SaveProviderDeps {
  access: Pick<ServerAccess, "open">;
  saved: Pick<SavedServer, "save">;
  keys: ServerKeys;
}

export class SaveProviderUseCase {
  public constructor(private readonly deps: SaveProviderDeps) {}

  public async execute(draft: ServerDraft): Promise<SavedProvider> {
    const server = serverOf(draft);
    const origin = webOriginOf(draft.baseUrl);

    if (origin.isNone()) return Result.fail({ code: "BASE_URL_INVALID" });

    if (server.model === "") return Result.fail({ code: "MODEL_REQUIRED" });

    const opened = await this.deps.access.open(draft.baseUrl);

    if (opened.isFailure) return Result.fail(opened.getError());

    const saved = await this.deps.saved.save(server);

    if (saved.isFailure) return Result.fail(saved.getError());

    await this.keepKey(draft, origin.unwrap());

    return Result.ok();
  }

  private async keepKey({ kind, apiKey }: ServerDraft, origin: string): Promise<void> {
    const key = apiKey.trim();

    if (kind === "openai-compatible" && key !== "") return this.deps.keys.setApiKey(key, origin);

    await this.deps.keys.clear();
  }
}
