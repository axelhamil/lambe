import type { SettingsReader } from "@lambe/settings/application/ports/settings-repository";
import type { ProviderSettings, Settings } from "@lambe/settings/domain/settings";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";

export interface RuntimeConfig {
  provider: ProviderSettings;
  target: LanguageCode;
  maxSegmentsPerRequest: number;
  firstRequestSegments: number;
  captionSentencesPerRequest: number;
  captionAheadMs: number;
}

const ENGINE = {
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
  };
}

export async function loadRuntimeConfig(store: SettingsReader): Promise<RuntimeConfig> {
  const { settings } = await store.load();

  return toRuntimeConfig(settings);
}
