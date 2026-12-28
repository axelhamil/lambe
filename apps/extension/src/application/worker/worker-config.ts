import type { GlossaryEntry } from "@lambe/batches/domain/glossary/glossary";
import { modelProfileOf } from "@lambe/batches/domain/prompt/model-profile";
import { Option } from "@lambe/kernel/option";
import type { ProviderSettings, Settings } from "@lambe/settings/domain/settings";

export interface WorkerConfig {
  provider: ProviderSettings;
  contextTokens: number;
  maxSegmentsPerBatch: number;
  guidelines: Option<string>;
  glossary: GlossaryEntry[];
  debug: boolean;
}

const MAX_SEGMENTS_PER_BATCH = 8;

export function toWorkerConfig({ provider, prompt, glossary, debug }: Settings): WorkerConfig {
  return {
    provider,
    contextTokens: modelProfileOf(provider.model).contextTokens,
    maxSegmentsPerBatch: MAX_SEGMENTS_PER_BATCH,
    guidelines: Option.some(prompt).filter((text) => text.trim() !== ""),
    glossary,
    debug,
  };
}
