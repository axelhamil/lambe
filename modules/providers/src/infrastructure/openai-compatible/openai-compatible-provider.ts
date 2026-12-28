import type { Option } from "@lambe/kernel/option";
import type { Result } from "@lambe/kernel/result";
import type { ModelCatalog } from "@lambe/translation/application/ports/model-catalog";
import type {
  ChatOptions,
  TranslationProvider,
} from "@lambe/translation/application/ports/translation-provider";
import type { ChatMessage } from "@lambe/translation/domain/contract/chat-message";
import {
  type ProviderError,
  providerError,
} from "@lambe/translation/domain/contract/provider-error";
import { z } from "zod/mini";
import { fetchJson } from "../http/fetch-json";
import type { FetchFn, ProviderFailures } from "../http/provider-request";
import { type ChatResult, streamChat } from "../http/stream-chat";
import { StreamEvents } from "./stream-events";

export interface OpenAiCompatibleConfig {
  baseUrl: string;
  model: string;
  apiKey: Option<string>;
  fetch: FetchFn;
  timeoutMs: number;
  now: () => number;
}

const modelsSchema = z.object({ data: z.array(z.object({ id: z.string() })) });

const REDACTED = "[redacted]";

const apiRootOf = (baseUrl: string): string =>
  `${baseUrl.replace(/\/+$/, "").replace(/\/v1$/, "")}/v1`;

function openAiFailures(baseUrl: string, model: string, timeoutMs: number): ProviderFailures {
  return {
    name: "The provider",
    refused(status) {
      if (status !== 401 && status !== 403) return undefined;

      return providerError(
        "PROVIDER_UNAUTHORIZED",
        `The provider at ${baseUrl} refused the request (HTTP ${status}). Check the API key.`,
        { baseUrl },
      );
    },
    modelMissing() {
      return providerError(
        "PROVIDER_MODEL_MISSING",
        `Model ${model} is not available at ${baseUrl}.`,
        { model },
      );
    },
    unreachable(reason) {
      return providerError(
        "PROVIDER_UNREACHABLE",
        `The provider is not reachable at ${baseUrl}. (${reason})`,
        { baseUrl },
      );
    },
    timeout() {
      return providerError(
        "PROVIDER_TIMEOUT",
        `The provider did not answer within ${timeoutMs} ms.`,
        { timeoutMs: String(timeoutMs) },
      );
    },
  };
}

export class OpenAiCompatibleProvider implements TranslationProvider, ModelCatalog {
  public readonly id = "openai-compatible";
  public readonly model: string;
  private readonly failures: ProviderFailures;
  private readonly apiKey: Option<string>;

  public constructor(private readonly config: OpenAiCompatibleConfig) {
    this.model = config.model;
    this.failures = openAiFailures(config.baseUrl, config.model, config.timeoutMs);
    this.apiKey = config.apiKey.filter((key) => key !== "");
  }

  public async chat(
    messages: ChatMessage[],
    { maxOutputTokens, onText, onStats, signal }: ChatOptions,
  ): Promise<ChatResult> {
    const { now } = this.config;
    const startedAt = now();
    const body = {
      model: this.model,
      messages,
      stream: true,
      stream_options: { include_usage: true },
      temperature: 0,
      ...(maxOutputTokens === undefined ? {} : { max_tokens: maxOutputTokens }),
    };

    const result = await streamChat({
      ...this.request("/chat/completions", signal),
      init: { method: "POST", headers: this.headers(), body: JSON.stringify(body) },
      decoder: new StreamEvents({ onText, onStats }, () => now() - startedAt),
    });

    return result.mapError((error) => this.redacted(error));
  }

  public async listModels(signal?: AbortSignal): Promise<Result<string[], ProviderError>> {
    const listed = await fetchJson({
      ...this.request("/models", signal),
      init: { method: "GET", headers: this.headers() },
      schema: modelsSchema,
    });

    return listed
      .map(({ data }) => data.map(({ id }) => id))
      .mapError((error) => this.redacted(error));
  }

  private request(path: string, signal: AbortSignal | undefined) {
    const { baseUrl, fetch, timeoutMs } = this.config;

    return {
      fetch,
      url: `${apiRootOf(baseUrl)}${path}`,
      timeoutMs,
      signal,
      failures: this.failures,
    };
  }

  private headers(): Record<string, string> {
    const json: Record<string, string> = { "content-type": "application/json" };

    return this.apiKey
      .map((key): Record<string, string> => ({ ...json, authorization: `Bearer ${key}` }))
      .unwrapOr(json);
  }

  private redacted(error: ProviderError): ProviderError {
    return this.apiKey
      .map((key) => {
        const hide = (text: string) => text.replaceAll(key, REDACTED);
        const params =
          error.params &&
          Object.fromEntries(
            Object.entries(error.params).map(([name, value]) => [name, hide(value)]),
          );

        return providerError(error.code, hide(error.message), params);
      })
      .unwrapOr(error);
  }
}
