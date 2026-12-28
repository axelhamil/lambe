import type { Result } from "@lambe/kernel/result";
import type { Settings } from "@lambe/settings/domain/settings";
import type { SecretsStore } from "@lambe/settings/infrastructure/chrome/secrets-store";
import type {
  LoadedSettings,
  SettingsProblem,
  SettingsStore,
} from "@lambe/settings/infrastructure/chrome/settings-store";
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from "react";

type Saved = Result<void, SettingsProblem>;

interface SettingsContextValue {
  loaded: LoadedSettings;
  update(change: (current: Settings) => Settings): Promise<Saved>;
  reset(): Promise<Saved>;
  secrets: SecretsStore;
  uiLanguage: string;
}

interface SettingsProviderProps {
  store: SettingsStore;
  secrets: SecretsStore;
  initial: LoadedSettings;
  defaults: Settings;
  uiLanguage: string;
  children: ReactNode;
}

const SettingsContext = createContext<SettingsContextValue | undefined>(undefined);

export function SettingsProvider({
  store,
  secrets,
  initial,
  defaults,
  uiLanguage,
  children,
}: SettingsProviderProps) {
  const [loaded, setLoaded] = useState(initial);

  useEffect(() => store.subscribe(setLoaded), [store]);

  const value = useMemo<SettingsContextValue>(() => {
    const reloaded = async (saving: Promise<Saved>): Promise<Saved> => {
      const saved = await saving;

      if (saved.isSuccess) setLoaded(await store.load());

      return saved;
    };

    return {
      loaded,
      update: (change) => reloaded(store.update(change)),
      reset: () => reloaded(store.save(defaults)),
      secrets,
      uiLanguage,
    };
  }, [loaded, store, secrets, defaults, uiLanguage]);

  return <SettingsContext value={value}>{children}</SettingsContext>;
}

export function useSettings(): SettingsContextValue {
  const context = useContext(SettingsContext);

  if (context === undefined) throw new Error("useSettings needs a SettingsProvider above it.");

  return context;
}
