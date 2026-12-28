import type { GlossaryEntry } from "@lambe/batches/domain/glossary/glossary";
import { modelProfileOf } from "@lambe/batches/domain/prompt/model-profile";
import { Option } from "@lambe/kernel/option";
import type { SettingsReader } from "@lambe/settings/application/ports/settings-repository";
import type { ProviderSettings, Settings } from "@lambe/settings/domain/settings";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";

export interface RuntimeConfig {
  provider: ProviderSettings;
  target: LanguageCode;
  contextTokens: number;
  maxSegmentsPerBatch: number;
  maxSegmentsPerRequest: number;
  firstRequestSegments: number;
  captionSentencesPerRequest: number;
  captionAheadMs: number;
  guidelines: Option<string>;
  glossary: GlossaryEntry[];
  debug: boolean;
}

const ENGINE = {
  maxSegmentsPerBatch: 8,
  maxSegmentsPerRequest: 12,
  firstRequestSegments: 3,
  captionSentencesPerRequest: 6,
  captionAheadMs: 60000,
};

const ENGLISH = LanguageCode.create("en").getValue();

export function toRuntimeConfig(settings: Settings): RuntimeConfig {
  return {
    ...ENGINE,
    provider: settings.provider,
    target: LanguageCode.create(settings.target).unwrapOr(ENGLISH),
    contextTokens: modelProfileOf(settings.provider.model).contextTokens,
    guidelines: Option.some(settings.prompt).filter((text) => text.trim() !== ""),
    glossary: settings.glossary,
    debug: settings.debug,
  };
}

export async function loadRuntimeConfig(store: SettingsReader): Promise<RuntimeConfig> {
  const { settings } = await store.load();

  return toRuntimeConfig(settings);
}
