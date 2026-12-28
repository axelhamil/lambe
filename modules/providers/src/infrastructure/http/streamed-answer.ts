import { Result } from "@lambe/kernel/result";
import type {
  ChatOptions,
  GenerationStats,
} from "@lambe/translation/application/ports/translation-provider";
import { providerError } from "@lambe/translation/domain/contract/provider-error";
import type { ChatResult } from "./stream-chat";

export type StreamListeners = Pick<ChatOptions, "onText" | "onStats">;

interface MissingMessages {
  end: string;
  content: string;
}

export const CUT_BY_LENGTH = "length";

export function jsonOf(line: string): unknown {
  try {
    return JSON.parse(line);
  } catch {
    return undefined;
  }
}

export class StreamedAnswer {
  public isCut = false;
  private content = "";
  private finished = false;

  public constructor(
    private readonly listeners: StreamListeners,
    private readonly missing: MissingMessages,
  ) {}

  public append(delta: string): void {
    if (delta === "") return;

    this.content += delta;
    this.listeners.onText?.(delta);
  }

  public finish(stats: GenerationStats): void {
    this.finished = true;
    this.listeners.onStats?.(stats);
  }

  public isDone(): boolean {
    return this.finished;
  }

  public result(): ChatResult {
    const { content, finished, isCut, missing } = this;

    if (!finished) return Result.fail(providerError("PROVIDER_BAD_RESPONSE", missing.end));

    if (content === "" && !isCut)
      return Result.fail(providerError("PROVIDER_BAD_RESPONSE", missing.content));

    return Result.ok({ text: content, isCut });
  }
}
