import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type { ModelCatalog } from "@lambe/translation/application/ports/model-catalog";
import type { LoadedModel, ModelMemory } from "@lambe/translation/application/ports/model-memory";
import type {
  ChatOptions,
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
import { fetchJson, probeAccess } from "../http/fetch-json";
import type { FetchFn, ProviderFailures } from "../http/provider-request";
import { type ChatResult, streamChat } from "../http/stream-chat";
import { ChatChunks } from "./chat-chunks";

export interface OllamaConfig {
  baseUrl: string;
  model: string;
  fetch: FetchFn;
  timeoutMs: number;
  origin: string;
}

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

const LONGEST_LIST_WAIT_MS = 3000;

const LIST_SHARE_OF_THE_DELAY = 0.1;

const CLOUD_MODEL = /[:-]cloud$/i;

const keepAliveOf = (ms: number): string => `${ms / 1000}s`;

function taggedName(name: string): string {
  const lower = name.toLowerCase();

  return /:[^/]*$/.test(lower) ? lower : `${lower}:latest`;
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
      decoder: new ChatChunks({ onText, onStats }),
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
