import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type { ModelCatalog } from "@lambe/translation/application/ports/model-catalog";
import type { LoadedModel, ModelMemory } from "@lambe/translation/application/ports/model-memory";
import type {
  ChatOptions,
  GenerationStats,
  TranslationProvider,
} from "@lambe/translation/application/ports/translation-provider";
import type { ChatMessage } from "@lambe/translation/domain/contract/chat-message";
import { MODEL_KEEP_ALIVE_MS } from "@lambe/translation/domain/contract/model-keep-alive";
import {
  type ProviderError,
  providerError,
} from "@lambe/translation/domain/contract/provider-error";
import { z } from "zod/mini";
import { pullCommand } from "../../domain/pull-command";
import {
  type ChatResult,
  CUT_BY_LENGTH,
  type FetchFn,
  fetchJson,
  jsonOf,
  type LineDecoder,
  type ProviderFailures,
  probeAccess,
  type StreamListeners,
  streamChat,
} from "../http/stream-support";

export interface OllamaConfig {
  baseUrl: string;
  model: string;
  fetch: FetchFn;
  timeoutMs: number;
  origin: string;
}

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

const tagsSchema = z.object({ models: z.array(z.object({ name: z.string() })) });

const runningSchema = z.object({
  models: z.array(
    z.object({
      name: z.string(),
      expires_at: z.iso.datetime({ offset: true }),
      context_length: z.optional(z.number()),
    }),
  ),
});

const keptSchema = z.object({ done: z.literal(true) });

type ChatChunk = z.infer<typeof chatChunkSchema>;

type ContentChunk = Exclude<ChatChunk, { error: string }>;

const LONGEST_LIST_WAIT_MS = 3000;

const LIST_SHARE_OF_THE_DELAY = 0.1;

const NANOS_PER_MS = 1_000_000;

const CLOUD_MODEL = /[:-]cloud$/i;

const keepAliveOf = (ms: number): string => `${ms / 1000}s`;

function taggedName(name: string): string {
  const lower = name.toLowerCase();

  return /:[^/]*$/.test(lower) ? lower : `${lower}:latest`;
}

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

class ChunkAccumulator implements LineDecoder {
  private content = "";
  private finished = false;
  private isCut = false;

  public constructor(private readonly listeners: StreamListeners) {}

  public push(line: string): Result<void, ProviderError> {
    if (line.trim() === "" || this.finished) return Result.ok();

    return parseChunk(line).flatMap((chunk): Result<void, ProviderError> => {
      if ("error" in chunk) {
        return Result.fail(
          providerError("PROVIDER_BAD_RESPONSE", `Ollama reported an error: ${chunk.error}`),
        );
      }

      const delta = chunk.message.content;

      this.content += delta;
      this.finished = chunk.done;
      this.isCut = chunk.done_reason === CUT_BY_LENGTH;

      if (delta !== "") this.listeners.onText(delta);

      if (chunk.done) this.listeners.onStats(statsOf(chunk));

      return Result.ok();
    });
  }

  public isDone(): boolean {
    return this.finished;
  }

  public result(): ChatResult {
    if (!this.finished) {
      return Result.fail(
        providerError("PROVIDER_BAD_RESPONSE", "Ollama closed the stream before done."),
      );
    }

    if (this.content === "" && !this.isCut) {
      return Result.fail(
        providerError("PROVIDER_BAD_RESPONSE", "Ollama answered without message.content."),
      );
    }

    return Result.ok({ text: this.content, isCut: this.isCut });
  }
}

function ollamaFailures({ baseUrl, model, timeoutMs, origin }: OllamaConfig): ProviderFailures {
  return {
    name: "Ollama",
    refused(status) {
      if (status !== 403) return undefined;

      return providerError(
        "PROVIDER_FORBIDDEN_ORIGIN",
        `Ollama refused requests from ${origin}. Add this origin to OLLAMA_ORIGINS, then restart Ollama.`,
        { origin },
      );
    },
    modelMissing() {
      return providerError(
        "PROVIDER_MODEL_MISSING",
        `Model ${model} is not installed. Run "${pullCommand(model)}".`,
        { model },
      );
    },
    unreachable(reason) {
      return providerError(
        "PROVIDER_UNREACHABLE",
        `Ollama is not reachable at ${baseUrl}. Start it with "ollama serve" or "sudo systemctl start ollama". (${reason})`,
        { baseUrl },
      );
    },
    timeout() {
      return providerError("PROVIDER_TIMEOUT", `Ollama did not answer within ${timeoutMs} ms.`, {
        timeoutMs: String(timeoutMs),
      });
    },
  };
}

export class OllamaProvider implements TranslationProvider, ModelCatalog, ModelMemory {
  public readonly id = "ollama";
  public readonly model: string;
  public readonly memory: ModelMemory | undefined;
  private readonly failures: ProviderFailures;

  public constructor(private readonly config: OllamaConfig) {
    this.model = config.model;
    this.memory = CLOUD_MODEL.test(config.model) ? undefined : this;
    this.failures = ollamaFailures(config);
  }

  public chat(
    messages: ChatMessage[],
    { contextTokens, maxOutputTokens, onText, onStats, signal }: ChatOptions,
  ): Promise<ChatResult> {
    const body = {
      model: this.model,
      messages,
      stream: true,
      keep_alive: keepAliveOf(MODEL_KEEP_ALIVE_MS),
      options: {
        temperature: 0,
        num_ctx: contextTokens,
        ...(maxOutputTokens === undefined ? {} : { num_predict: maxOutputTokens }),
      },
    };

    return streamChat({
      ...this.request("/api/chat", signal),
      init: {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      },
      decoder: new ChunkAccumulator({
        onText: onText ?? (() => undefined),
        onStats: onStats ?? (() => undefined),
      }),
    });
  }

  public async listModels(signal?: AbortSignal): Promise<Result<string[], ProviderError>> {
    const tags = await fetchJson({
      ...this.request("/api/tags", signal),
      init: { method: "GET" },
      schema: tagsSchema,
    });

    if (tags.isFailure) return Result.fail(tags.getError());

    const access = await probeAccess({
      ...this.request("/api/show", signal),
      init: {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model: this.model }),
      },
    });

    if (access.isFailure) return Result.fail(access.getError());

    return Result.ok(tags.getValue().models.map(({ name }) => name));
  }

  public async loadedModel(): Promise<Result<Option<LoadedModel>, ProviderError>> {
    const running = await fetchJson({
      ...this.request("/api/ps", undefined),
      timeoutMs: Math.min(LONGEST_LIST_WAIT_MS, this.config.timeoutMs * LIST_SHARE_OF_THE_DELAY),
      init: { method: "GET" },
      schema: runningSchema,
    });

    return running.map(({ models }) =>
      Option.fromNullable(
        models.find(({ name }) => taggedName(name) === taggedName(this.model)),
      ).map(({ expires_at, context_length }) => ({
        expiresAt: Date.parse(expires_at),
        contextTokens: Option.fromNullable(context_length),
      })),
    );
  }

  public async keepLoadedFor(
    ms: number,
    contextTokens: number,
  ): Promise<Result<void, ProviderError>> {
    const body = {
      model: this.model,
      messages: [],
      stream: false,
      keep_alive: keepAliveOf(ms),
      options: { num_ctx: contextTokens },
    };
    const kept = await fetchJson({
      ...this.request("/api/chat", undefined),
      init: {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      },
      schema: keptSchema,
    });

    return kept.map(() => undefined);
  }

  private request(path: string, signal: AbortSignal | undefined) {
    const { baseUrl, fetch, timeoutMs } = this.config;

    return {
      fetch,
      url: `${baseUrl.replace(/\/+$/, "")}${path}`,
      timeoutMs,
      signal,
      failures: this.failures,
    };
  }
}
