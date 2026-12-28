import { Result } from "@lambe/kernel/result";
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

const counter = z._default(z.number().check(z.nonnegative()), 0);

const streamEventSchema = z.union([
  z.object({ error: z.union([z.string(), z.object({ message: z.string() })]) }),
  z.object({
    choices: z.array(
      z.object({
        delta: z._default(z.object({ content: z.nullish(z.string()) }), {}),
        finish_reason: z.catch(z.nullish(z.string()), null),
      }),
    ),
    usage: z.nullish(z.object({ prompt_tokens: counter, completion_tokens: counter })),
  }),
]);

const DONE = "[DONE]";

const DATA_PREFIX = "data:";

type StreamEvent = z.infer<typeof streamEventSchema>;

function parseEvent(payload: string): Result<StreamEvent, ProviderError> {
  const parsed = streamEventSchema.safeParse(jsonOf(payload));

  if (parsed.success) return Result.ok(parsed.data);

  return Result.fail(
    providerError(
      "PROVIDER_BAD_RESPONSE",
      "The provider streamed an event that is not a chat chunk.",
    ),
  );
}

export class StreamEvents implements LineDecoder {
  private readonly answer: StreamedAnswer;
  private promptTokens = 0;
  private outputTokens = 0;

  public constructor(
    listeners: StreamListeners,
    private readonly elapsedMs: () => number,
  ) {
    this.answer = new StreamedAnswer(listeners, {
      end: `The provider closed the stream before ${DONE}.`,
      content: "The provider answered without any content.",
    });
  }

  public push(line: string): Result<void, ProviderError> {
    const trimmed = line.trim();

    if (this.isDone() || !trimmed.startsWith(DATA_PREFIX)) return Result.ok();

    const payload = trimmed.slice(DATA_PREFIX.length).trim();

    if (payload === DONE) return Result.ok(this.finish());

    return parseEvent(payload).flatMap((event): Result<void, ProviderError> => {
      if ("error" in event) {
        const detail = typeof event.error === "string" ? event.error : event.error.message;

        return Result.fail(
          providerError("PROVIDER_BAD_RESPONSE", `The provider reported an error: ${detail}`),
        );
      }

      for (const choice of event.choices) {
        this.answer.append(choice.delta.content ?? "");
        this.answer.isCut ||= choice.finish_reason === CUT_BY_LENGTH;
      }

      if (event.usage) {
        this.promptTokens = event.usage.prompt_tokens;
        this.outputTokens = event.usage.completion_tokens;
      }

      return Result.ok();
    });
  }

  public isDone(): boolean {
    return this.answer.isDone();
  }

  public result(): ChatResult {
    return this.answer.result();
  }

  private finish(): void {
    this.answer.finish({
      loadMs: 0,
      promptTokens: this.promptTokens,
      promptMs: 0,
      outputTokens: this.outputTokens,
      outputMs: 0,
      totalMs: this.elapsedMs(),
    });
  }
}
