import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import { defaultSettings, type Settings } from "../../domain/settings";
import type { SettingsRepository } from "../ports/settings-repository";

export function inMemorySettings(initial: Partial<Settings> = {}) {
  let settings: Settings = { ...defaultSettings("en"), ...initial };

  const store: SettingsRepository = {
    load: async () => ({ settings, problem: Option.none() }),
    subscribe: () => () => undefined,
    save: async (next) => {
      settings = next;

      return Result.ok(next);
    },
    update: (change) => store.save(change(settings)),
  };

  return { store, current: () => settings };
}
