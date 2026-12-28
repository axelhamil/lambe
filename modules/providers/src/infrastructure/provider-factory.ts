import { Option } from "@lambe/kernel/option";
import type { ModelMemory } from "@lambe/translation/application/ports/model-memory";
import type { TranslationProvider } from "@lambe/translation/application/ports/translation-provider";
import type { ServerConnector } from "../application/ports/server-connector";
import type { Server } from "../domain/server";
import { type OllamaConfig, OllamaProvider } from "./ollama/ollama-provider";
import { OpenAiCompatibleProvider } from "./openai-compatible/openai-compatible-provider";

export interface ProviderTarget extends Server {
  timeoutMs: number;
}

export interface ProviderEnv {
  fetch: OllamaConfig["fetch"];
  apiKey: Option<string>;
  origin: string;
  now: () => number;
}

export function providerFor(
  provider: ProviderTarget,
  env: ProviderEnv,
): OllamaProvider | OpenAiCompatibleProvider {
  const common = {
    baseUrl: provider.baseUrl,
    model: provider.model,
    fetch: env.fetch,
    timeoutMs: provider.timeoutMs,
  };

  if (provider.kind === "openai-compatible") {
    return new OpenAiCompatibleProvider({ ...common, apiKey: env.apiKey, now: env.now });
  }

  return new OllamaProvider({ ...common, origin: env.origin });
}

export function memoryOf(
  target: ProviderTarget,
  env: Omit<ProviderEnv, "apiKey">,
): Option<ModelMemory> {
  const provider: TranslationProvider = providerFor(target, { ...env, apiKey: Option.none() });

  return Option.fromNullable(provider.memory);
}

export function serverConnector(env: Omit<ProviderEnv, "apiKey">): ServerConnector {
  return {
    connect: ({ apiKey, ...server }, timeoutMs) =>
      providerFor({ ...server, timeoutMs }, { ...env, apiKey: Option.some(apiKey) }),
  };
}
