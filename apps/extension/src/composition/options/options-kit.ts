import type { HostAccess } from "@lambe/access/application/ports/host-access";
import { PermissionChanges } from "@lambe/access/application/services/permission-changes";
import { ServerAccess } from "@lambe/access/application/services/server-access";
import { AcceptDisclosureUseCase } from "@lambe/access/application/use-cases/accept-disclosure.use-case";
import { AllowSiteUseCase } from "@lambe/access/application/use-cases/allow-site.use-case";
import { AllowYoutubeEmbedsUseCase } from "@lambe/access/application/use-cases/allow-youtube-embeds.use-case";
import { ChangeSiteRuleUseCase } from "@lambe/access/application/use-cases/change-site-rule.use-case";
import { RemoveSiteUseCase } from "@lambe/access/application/use-cases/remove-site.use-case";
import { ShowDotEverywhereUseCase } from "@lambe/access/application/use-cases/show-dot-everywhere.use-case";
import { SwitchYoutubeCaptionsUseCase } from "@lambe/access/application/use-cases/switch-youtube-captions.use-case";
import { extensionOriginOf } from "@lambe/access/domain/patterns/site-pattern";
import { onGrantsChanged } from "@lambe/access/infrastructure/chrome/chrome-host-access";
import { ClearTranslationCacheUseCase } from "@lambe/batches/application/use-cases/clear-translation-cache.use-case";
import { DEFAULT_GUIDELINES, guidelinesIdOf } from "@lambe/batches/domain/prompt/guidelines";
import { modelProfileOf } from "@lambe/batches/domain/prompt/model-profile";
import { StorageTranslationCache } from "@lambe/batches/infrastructure/cache/storage-translation-cache";
import { sha256Hasher } from "@lambe/batches/infrastructure/hashing/sha256-hasher";
import { ConnectionCheck } from "@lambe/providers/application/services/connection-check";
import { CheckReplyModeUseCase } from "@lambe/providers/application/use-cases/check-reply-mode.use-case";
import { LookUpModelsUseCase } from "@lambe/providers/application/use-cases/look-up-models.use-case";
import { SaveProviderUseCase } from "@lambe/providers/application/use-cases/save-provider.use-case";
import { TestConnectionUseCase } from "@lambe/providers/application/use-cases/test-connection.use-case";
import {
  type ProviderEnv,
  serverConnector,
} from "@lambe/providers/infrastructure/provider-factory";
import type { SecretsRepository } from "@lambe/settings/application/ports/secrets-repository";
import type { SettingsRepository } from "@lambe/settings/application/ports/settings-repository";
import { AddGlossaryTermUseCase } from "@lambe/settings/application/use-cases/add-glossary-term.use-case";
import { ChangeSettingsUseCase } from "@lambe/settings/application/use-cases/change-settings.use-case";
import { ResetSettingsUseCase } from "@lambe/settings/application/use-cases/reset-settings.use-case";
import { SaveGuidelinesUseCase } from "@lambe/settings/application/use-cases/save-guidelines.use-case";
import { AnnouncingSettings } from "@lambe/settings/infrastructure/announcing-settings";
import { currentShortcut, SELECTION_COMMAND } from "../../infrastructure/chrome/shortcut";
import type {
  OptionsActions,
  OptionsKit,
} from "../../presentation/shell/options-page/options-context";
import { accessRules } from "../adapters/access-rules";
import { savedServer } from "../adapters/saved-server";

export interface OptionsKitDeps {
  store: SettingsRepository;
  secrets: SecretsRepository;
  hostAccess: HostAccess;
  fetch: ProviderEnv["fetch"];
  uiLanguage: string;
}

const SHORTCUTS_PAGE = "chrome://extensions/shortcuts";

const extensionOrigin = (): string => extensionOriginOf(chrome.runtime.id);

type AccessActions = Pick<
  OptionsActions,
  | "acceptDisclosure"
  | "showDotEverywhere"
  | "allowSite"
  | "changeSiteRule"
  | "removeSite"
  | "switchYoutubeCaptions"
  | "allowYoutubeEmbeds"
>;

type ProviderActions = Pick<
  OptionsActions,
  "testConnection" | "lookUpModels" | "checkReplyMode" | "saveProvider"
>;

function accessActions(settings: SettingsRepository, hostAccess: HostAccess): AccessActions {
  const rules = accessRules(settings);
  const permissions = new PermissionChanges(rules, hostAccess);

  return {
    acceptDisclosure: new AcceptDisclosureUseCase({
      rules,
      access: hostAccess,
      now: Date.now,
    }),
    showDotEverywhere: new ShowDotEverywhereUseCase(permissions),
    allowSite: new AllowSiteUseCase(permissions),
    changeSiteRule: new ChangeSiteRuleUseCase(permissions),
    removeSite: new RemoveSiteUseCase(permissions),
    switchYoutubeCaptions: new SwitchYoutubeCaptionsUseCase(permissions),
    allowYoutubeEmbeds: new AllowYoutubeEmbedsUseCase(permissions),
  };
}

function providerActions(
  settings: SettingsRepository,
  { secrets, hostAccess, fetch }: OptionsKitDeps,
): ProviderActions {
  const access = new ServerAccess(hostAccess);
  const servers = serverConnector({ fetch, origin: extensionOrigin(), now: Date.now });
  const connection = new ConnectionCheck(servers);

  return {
    testConnection: new TestConnectionUseCase(access, connection),
    lookUpModels: new LookUpModelsUseCase(access, connection),
    checkReplyMode: new CheckReplyModeUseCase({
      servers,
      contextTokensOf: (model) => modelProfileOf(model).contextTokens,
    }),
    saveProvider: new SaveProviderUseCase({ access, saved: savedServer(settings), keys: secrets }),
  };
}

export function optionsKit(deps: OptionsKitDeps): OptionsKit {
  const { store, secrets, hostAccess, uiLanguage } = deps;
  const settings = new AnnouncingSettings(store);
  const cache = new StorageTranslationCache(chrome.storage.local);

  return {
    settings,
    actions: {
      ...accessActions(settings, hostAccess),
      ...providerActions(settings, deps),
      changeSettings: new ChangeSettingsUseCase(settings),
      resetSettings: new ResetSettingsUseCase(settings, uiLanguage),
      addGlossaryTerm: new AddGlossaryTermUseCase(settings),
      saveGuidelines: new SaveGuidelinesUseCase(settings, DEFAULT_GUIDELINES),
      clearTranslationCache: new ClearTranslationCacheUseCase(cache),
    },
    reads: {
      apiKeyFor: (baseUrl) => secrets.apiKeyFor(baseUrl),
      grantedOrigins: () => hostAccess.granted(),
      onGrantsChanged,
      cacheSize: () => cache.size(),
      guidelinesIdOf: (prompt) => guidelinesIdOf(prompt, sha256Hasher),
      toggleShortcut: () => currentShortcut(chrome.commands),
      selectionShortcut: () => currentShortcut(chrome.commands, SELECTION_COMMAND),
    },
    host: {
      uiLanguage,
      version: () => chrome.runtime.getManifest().version,
      origin: extensionOrigin,
      openShortcutsPage: async () => {
        await chrome.tabs.create({ url: SHORTCUTS_PAGE });
      },
    },
  };
}
