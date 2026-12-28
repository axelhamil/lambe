import { Option } from "@lambe/kernel/option";
import {
  type OllamaConfig,
  OllamaProvider,
} from "@lambe/providers/infrastructure/ollama/ollama-provider";
import { OpenAiCompatibleProvider } from "@lambe/providers/infrastructure/openai-compatible/openai-compatible-provider";
import type { ProviderSettings } from "@lambe/settings/domain/settings";
import type { ModelMemory } from "@lambe/translation/application/ports/model-memory";
import type { TranslationProvider } from "@lambe/translation/application/ports/translation-provider";

export type ProviderTarget = Pick<ProviderSettings, "kind" | "baseUrl" | "model" | "timeoutMs">;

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
