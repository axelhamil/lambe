import { Result } from "@lambe/kernel/result";
import type { GenerationStats } from "@lambe/translation/application/ports/translation-provider";
import {
  type ProviderError,
  providerError,
} from "@lambe/translation/domain/contract/provider-error";
import { z } from "zod/mini";
import type { ChatResult, LineDecoder } from "../http/stream-chat";
import {
  CUT_BY_LENGTH,
  jsonOf,
  StreamedAnswer,
  type StreamListeners,
} from "../http/streamed-answer";

const counter = z.catch(z.number().check(z.nonnegative()), 0);

const chatChunkSchema = z.union([
  z.object({ error: z.string() }),
  z.object({
    message: z.object({ content: z.string() }),
    done: z.boolean(),
    done_reason: z.catch(z.nullish(z.string()), null),
    load_duration: counter,
    prompt_eval_count: counter,
    prompt_eval_duration: counter,
    eval_count: counter,
    eval_duration: counter,
    total_duration: counter,
  }),
]);

type ChatChunk = z.infer<typeof chatChunkSchema>;

type ContentChunk = Exclude<ChatChunk, { error: string }>;

const NANOS_PER_MS = 1_000_000;

function statsOf(chunk: ContentChunk): GenerationStats {
  const ms = (nanos: number) => Math.round(nanos / NANOS_PER_MS);

  return {
    loadMs: ms(chunk.load_duration),
    promptTokens: chunk.prompt_eval_count,
    promptMs: ms(chunk.prompt_eval_duration),
    outputTokens: chunk.eval_count,
    outputMs: ms(chunk.eval_duration),
    totalMs: ms(chunk.total_duration),
  };
}

function parseChunk(line: string): Result<ChatChunk, ProviderError> {
  const parsed = chatChunkSchema.safeParse(jsonOf(line));

  if (parsed.success) return Result.ok(parsed.data);

  return Result.fail(
    providerError("PROVIDER_BAD_RESPONSE", "Ollama streamed a line that is not a chat chunk."),
  );
}

export class ChatChunks implements LineDecoder {
  private readonly answer: StreamedAnswer;

  public constructor(listeners: StreamListeners) {
    this.answer = new StreamedAnswer(listeners, {
      end: "Ollama closed the stream before done.",
      content: "Ollama answered without message.content.",
    });
  }

  public push(line: string): Result<void, ProviderError> {
    if (line.trim() === "" || this.isDone()) return Result.ok();

    return parseChunk(line).flatMap((chunk): Result<void, ProviderError> => {
      if ("error" in chunk) {
        return Result.fail(
          providerError("PROVIDER_BAD_RESPONSE", `Ollama reported an error: ${chunk.error}`),
        );
      }

      this.answer.isCut = chunk.done_reason === CUT_BY_LENGTH;
      this.answer.append(chunk.message.content);

      if (chunk.done) this.answer.finish(statsOf(chunk));

      return Result.ok();
    });
  }

  public isDone(): boolean {
    return this.answer.isDone();
  }

  public result(): ChatResult {
    return this.answer.result();
  }
}
