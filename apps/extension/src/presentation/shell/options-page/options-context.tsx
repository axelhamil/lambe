import type { AcceptDisclosureUseCase } from "@lambe/access/application/use-cases/accept-disclosure.use-case";
import type { AllowSiteUseCase } from "@lambe/access/application/use-cases/allow-site.use-case";
import type { AllowYoutubeEmbedsUseCase } from "@lambe/access/application/use-cases/allow-youtube-embeds.use-case";
import type { ChangeSiteRuleUseCase } from "@lambe/access/application/use-cases/change-site-rule.use-case";
import type { RemoveSiteUseCase } from "@lambe/access/application/use-cases/remove-site.use-case";
import type { ShowDotEverywhereUseCase } from "@lambe/access/application/use-cases/show-dot-everywhere.use-case";
import type { SwitchYoutubeCaptionsUseCase } from "@lambe/access/application/use-cases/switch-youtube-captions.use-case";
import type { CacheSize } from "@lambe/batches/infrastructure/cache/storage-translation-cache";
import type { Option } from "@lambe/kernel/option";
import type { CheckReplyModeUseCase } from "@lambe/providers/application/use-cases/check-reply-mode.use-case";
import type { LookUpModelsUseCase } from "@lambe/providers/application/use-cases/look-up-models.use-case";
import type { SaveProviderUseCase } from "@lambe/providers/application/use-cases/save-provider.use-case";
import type { TestConnectionUseCase } from "@lambe/providers/application/use-cases/test-connection.use-case";
import type {
  LoadedSettings,
  SettingsReader,
} from "@lambe/settings/application/ports/settings-repository";
import type { AddGlossaryTermUseCase } from "@lambe/settings/application/use-cases/add-glossary-term.use-case";
import type { ChangeSettingsUseCase } from "@lambe/settings/application/use-cases/change-settings.use-case";
import type { ResetSettingsUseCase } from "@lambe/settings/application/use-cases/reset-settings.use-case";
import type { SaveGuidelinesUseCase } from "@lambe/settings/application/use-cases/save-guidelines.use-case";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";

export interface OptionsActions {
  changeSettings: ChangeSettingsUseCase;
  resetSettings: ResetSettingsUseCase;
  addGlossaryTerm: AddGlossaryTermUseCase;
  saveGuidelines: SaveGuidelinesUseCase;
  acceptDisclosure: AcceptDisclosureUseCase;
  showDotEverywhere: ShowDotEverywhereUseCase;
  allowSite: AllowSiteUseCase;
  changeSiteRule: ChangeSiteRuleUseCase;
  removeSite: RemoveSiteUseCase;
  switchYoutubeCaptions: SwitchYoutubeCaptionsUseCase;
  allowYoutubeEmbeds: AllowYoutubeEmbedsUseCase;
  testConnection: TestConnectionUseCase;
  lookUpModels: LookUpModelsUseCase;
  checkReplyMode: CheckReplyModeUseCase;
  saveProvider: SaveProviderUseCase;
  clearTranslationCache: { execute(): Promise<void> };
}

export interface OptionsReads {
  apiKeyFor(baseUrl: string): Promise<Option<string>>;
  grantedOrigins(): Promise<string[]>;
  onGrantsChanged(listener: () => void): () => void;
  cacheSize(): Promise<CacheSize>;
  guidelinesIdOf(prompt: string): Promise<string>;
  toggleShortcut(): Promise<string>;
  selectionShortcut(): Promise<string>;
}

export interface OptionsHost {
  uiLanguage: string;
  version(): string;
  origin(): string;
  openShortcutsPage(): Promise<void>;
}

export interface OptionsKit {
  settings: SettingsReader;
  actions: OptionsActions;
  reads: OptionsReads;
  host: OptionsHost;
}

interface OptionsContextValue extends Omit<OptionsKit, "settings"> {
  loaded: LoadedSettings;
}

export interface OptionsProviderProps {
  kit: OptionsKit;
  initial: LoadedSettings;
  children: ReactNode;
}

const OptionsContext = createContext<OptionsContextValue | undefined>(undefined);

export function OptionsProvider({ kit, initial, children }: OptionsProviderProps) {
  const { settings, actions, reads, host } = kit;
  const [loaded, setLoaded] = useState(initial);

  useEffect(() => settings.subscribe(setLoaded), [settings]);

  return <OptionsContext value={{ loaded, actions, reads, host }}>{children}</OptionsContext>;
}

export function useOptions(): OptionsContextValue {
  const context = useContext(OptionsContext);

  if (context === undefined) throw new Error("useOptions needs an OptionsProvider above it.");

  return context;
}
