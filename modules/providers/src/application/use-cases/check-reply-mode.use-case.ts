import { type ServerDraft, serverOf } from "../../domain/server";
import type { ServerConnector } from "../ports/server-connector";
import { ReplyQueue } from "../services/reply-queue";

export type ReplyMode = "together" | "one-by-one";

export interface CheckReplyModeDeps {
  servers: ServerConnector;
  contextTokensOf(model: string): number;
}

const REPLY_TIMEOUT_MS = 120_000;

export class CheckReplyModeUseCase {
  public constructor(private readonly deps: CheckReplyModeDeps) {}

  public async execute(draft: ServerDraft, signal: AbortSignal): Promise<ReplyMode> {
    const server = serverOf(draft);
    const provider = this.deps.servers.connect(
      { ...server, apiKey: draft.apiKey.trim() },
      REPLY_TIMEOUT_MS,
    );

    if (provider.memory === undefined) return "together";

    const contextTokens = this.deps.contextTokensOf(server.model);
    const loadedBefore = await provider.memory.loadedModel();
    const isOneByOne = await new ReplyQueue({ provider, contextTokens }).answersOneByOne(signal);
    const isLoadedByThisCheck = loadedBefore.isSuccess && loadedBefore.getValue().isNone();

    if (isLoadedByThisCheck) await provider.memory.keepLoadedFor(0, contextTokens);

    return isOneByOne ? "one-by-one" : "together";
  }
}
