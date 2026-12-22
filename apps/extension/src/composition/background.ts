import { Option } from "@lambe/kernel/option";
import type { BatchTranslateOptions } from "@lambe/translation/application/batch-translation.service";
import { chromeHostAccess } from "../access/host-access";
import { reconciler } from "../access/reconcile";
import { chromeScriptRegistrar } from "../access/script-registrar";
import { extensionOriginOf } from "../access/web-origin";
import {
  activateTab,
  showUnavailable,
  type TabRequest,
  type TabScripting,
} from "../activation/activate-tab";
import { installSelectionMenu, SELECTION_MENU_ID } from "../activation/selection-menu";
import { currentShortcut, SELECTION_COMMAND, TOGGLE_COMMAND } from "../activation/shortcut";
import { SessionLeaseStore } from "../adapters/chrome/session-lease-store";
import { StorageTranslationCache } from "../adapters/chrome/storage-translation-cache";
import { t } from "../i18n/t";
import { createLogger, debugSetting } from "../logging/logger";
import { autoTranslateMessageSchema } from "../messaging/auto-translate.contract";
import { installedModelsMessageSchema } from "../messaging/installed-models.contract";
import { loadPanelsMessageSchema } from "../messaging/load-panels.contract";
import {
  type OpenOptionsMessage,
  openOptionsMessageSchema,
  optionsPathOf,
} from "../messaging/open-options.contract";
import { shortcutMessageSchema } from "../messaging/shortcut.contract";
import { TOGGLE_MESSAGE } from "../messaging/toggle.contract";
import {
  TRANSLATE_PORT_NAME,
  type TranslateBatchResponse,
} from "../messaging/translate-batch.contract";
import {
  respondToTranslateBatch,
  serveTranslatePort,
  unexpectedFailure,
} from "../messaging/translate-batch.handler";
import { translateSelectionMessage } from "../messaging/translate-selection.contract";
import { warmUpMessageSchema } from "../messaging/warm-up.contract";
import { ModelKeeper } from "../model-memory/model-keeper";
import { PANELS_SCRIPT } from "../permissions";
import { SecretsStore } from "../settings/secrets-store";
import { SettingsStore } from "../settings/settings-store";
import { type PanelRequests, panelRequests } from "./panel-requests";
import { memoryOf, providerFor } from "./provider-factory";
import { type WorkerEnv, WorkerHost, workerBuilder } from "./worker-host";

function settingsStore(): SettingsStore {
  return new SettingsStore(chrome.storage.local, chrome.i18n.getUILanguage());
}

function workerEnv(): WorkerEnv {
  const settings = settingsStore();
  const env = {
    fetch: globalThis.fetch.bind(globalThis),
    origin: extensionOriginOf(chrome.runtime.id),
    now: Date.now,
    log: createLogger(debugSetting(settings)),
  };
  const keeper = new ModelKeeper({
    leases: new SessionLeaseStore(chrome.storage.session),
    memoryOf: (target) => memoryOf(target, env),
    currentTarget: async () => (await settings.load()).settings.provider,
    pause: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: env.now,
    log: env.log,
  });

  settings.subscribe(() => keeper.review());

  return { ...env, cache: new StorageTranslationCache(chrome.storage.local), keeper };
}

function workerHost(env: WorkerEnv): WorkerHost {
  return new WorkerHost({
    settings: settingsStore(),
    secrets: new SecretsStore(chrome.storage.local),
    build: workerBuilder(env),
  });
}

const tabScripting: TabScripting = {
  sendMessage: (tabId, message) => chrome.tabs.sendMessage(tabId, message),
  injectFiles: async (tabId, files) => {
    await chrome.scripting.executeScript({ target: { tabId }, files });
  },
};

async function activate(tabId: number | undefined, request?: TabRequest): Promise<void> {
  if (tabId === undefined) return;

  const deps = {
    tabs: tabScripting,
    settings: settingsStore(),
    openOptions: () => chrome.runtime.openOptionsPage(),
  };

  try {
    const outcome = await activateTab(deps, tabId, request);

    if (outcome !== "unavailable") return;

    await showUnavailable(chrome.action, tabId, {
      unavailable: t("ext.unavailableTitle"),
      idle: t("ext.actionTitle"),
    });
  } catch (cause) {
    console.error("Lambë could not activate the tab.", cause);
  }
}

async function activateActiveTab(request: TabRequest): Promise<void> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    await activate(tab?.id, request);
  } catch (cause) {
    console.error("Lambë could not find the active tab.", cause);
  }
}

async function openOptions(message: OpenOptionsMessage): Promise<void> {
  if (message.section === undefined) {
    await chrome.runtime.openOptionsPage();

    return;
  }

  await chrome.tabs.create({ url: chrome.runtime.getURL(optionsPathOf(message)) });
}

function serveOpenOptions(): void {
  chrome.runtime.onMessage.addListener((payload) => {
    const message = openOptionsMessageSchema.safeParse(payload);

    if (!message.success) return false;

    void openOptions(message.data).catch((cause: unknown) => {
      console.error("Lambë could not open its settings.", cause);
    });

    return false;
  });
}

function serveShortcut(): void {
  chrome.runtime.onMessage.addListener((payload, _sender, reply) => {
    if (!shortcutMessageSchema.safeParse(payload).success) return false;

    void currentShortcut(chrome.commands)
      .catch(() => "")
      .then(reply);

    return true;
  });
}

async function injectPanels({ tab, documentId }: chrome.runtime.MessageSender): Promise<void> {
  if (tab?.id === undefined || documentId === undefined) return;

  await chrome.scripting.executeScript({
    target: { tabId: tab.id, documentIds: [documentId] },
    files: [PANELS_SCRIPT],
  });
}

function servePanels(): void {
  chrome.runtime.onMessage.addListener((payload, sender, reply) => {
    if (!loadPanelsMessageSchema.safeParse(payload).success) return false;

    void injectPanels(sender)
      .catch((cause: unknown) => console.error("Lambë could not load its panels.", cause))
      .then(() => reply());

    return true;
  });
}

function requestsOf(env: WorkerEnv): PanelRequests {
  return panelRequests({
    settings: settingsStore(),
    access: chromeHostAccess,
    catalogOf: (provider) => providerFor(provider, { ...env, apiKey: Option.none() }),
    openOptions,
  });
}

function serveQuickPanel(requests: PanelRequests): void {
  chrome.runtime.onMessage.addListener((payload, _sender, reply) => {
    if (!installedModelsMessageSchema.safeParse(payload).success) return false;

    void requests
      .installedModels()
      .catch((cause: unknown) => {
        console.error("Lambë could not list the models.", cause);

        return {};
      })
      .then(reply);

    return true;
  });
  chrome.runtime.onMessage.addListener((payload) => {
    const message = autoTranslateMessageSchema.safeParse(payload);

    if (!message.success) return false;

    void requests.autoTranslate(message.data.origin).catch((cause: unknown) => {
      console.error("Lambë could not translate this site on its own.", cause);
    });

    return false;
  });
}

function serveWarmUp(host: WorkerHost): void {
  chrome.runtime.onMessage.addListener((payload, _sender, reply) => {
    if (!warmUpMessageSchema.safeParse(payload).success) return false;

    void host
      .warmUp()
      .catch((cause: unknown) => console.error("Lambë could not load the model early.", cause))
      .then(() => reply());

    return true;
  });
}

function serveSelectionMenu(): void {
  const install = (): void => {
    void installSelectionMenu(chrome.contextMenus, t("ext.menuSelection")).catch((cause: unknown) =>
      console.error("Lambë could not add its menu.", cause),
    );
  };

  chrome.runtime.onInstalled.addListener(install);
  chrome.runtime.onStartup.addListener(install);
  chrome.contextMenus.onClicked.addListener(({ menuItemId, selectionText }, tab) => {
    if (menuItemId !== SELECTION_MENU_ID) return;

    void activate(tab?.id, translateSelectionMessage(selectionText));
  });
}

const COMMAND_REQUESTS: Record<string, TabRequest> = {
  [TOGGLE_COMMAND]: TOGGLE_MESSAGE,
  [SELECTION_COMMAND]: translateSelectionMessage(),
};

function syncScriptRegistrations(): void {
  const settings = settingsStore();
  const sync = reconciler({ settings, access: chromeHostAccess, registrar: chromeScriptRegistrar });
  const resync = (): void => {
    void sync();
  };

  chrome.runtime.onInstalled.addListener(resync);
  chrome.runtime.onStartup.addListener(resync);
  chrome.permissions.onAdded.addListener(resync);
  chrome.permissions.onRemoved.addListener(resync);
  settings.subscribe(resync);
  resync();
}

export function startBackground(): void {
  syncScriptRegistrations();
  serveOpenOptions();
  serveShortcut();
  servePanels();
  serveSelectionMenu();

  const env = workerEnv();
  const host = workerHost(env);

  serveWarmUp(host);
  serveQuickPanel(requestsOf(env));

  const answer = async (
    payload: unknown,
    options: BatchTranslateOptions,
  ): Promise<TranslateBatchResponse> => {
    try {
      const service = await host.service();

      if (service.isFailure) return { ok: false, error: service.getError() };

      return await respondToTranslateBatch(payload, service.getValue(), options);
    } catch (cause) {
      return unexpectedFailure(cause);
    }
  };

  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== TRANSLATE_PORT_NAME) return;

    port.onDisconnect.addListener(() => {
      void chrome.runtime.lastError;
    });
    serveTranslatePort(port, answer, host);
    env.keeper.follow(port);
  });

  chrome.runtime.onInstalled.addListener(({ reason }) => {
    if (reason !== "install") return;

    void chrome.runtime.openOptionsPage().catch((cause: unknown) => {
      console.error("Lambë could not open its settings.", cause);
    });
  });

  chrome.action.onClicked.addListener((tab) => {
    void activate(tab.id);
  });

  chrome.commands.onCommand.addListener((command, tab) => {
    const request = COMMAND_REQUESTS[command];

    if (request === undefined) return;

    void (tab?.id === undefined ? activateActiveTab(request) : activate(tab.id, request));
  });
}
