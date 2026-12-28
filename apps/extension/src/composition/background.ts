import type { TabScripting } from "@lambe/access/application/ports/tab-scripting";
import { ConsentGate } from "@lambe/access/application/services/consent-gate";
import { SyncQueue } from "@lambe/access/application/sessions/sync-queue";
import { ActivateTabUseCase } from "@lambe/access/application/use-cases/activate-tab.use-case";
import { AutoTranslateSiteUseCase } from "@lambe/access/application/use-cases/auto-translate-site.use-case";
import { SyncScriptsUseCase } from "@lambe/access/application/use-cases/sync-scripts.use-case";
import { PANELS_SCRIPT } from "@lambe/access/domain/extension-scripts";
import { extensionOriginOf } from "@lambe/access/domain/patterns/site-pattern";
import { chromeHostAccess } from "@lambe/access/infrastructure/chrome/chrome-host-access";
import { chromeScriptRegistrar } from "@lambe/access/infrastructure/chrome/chrome-script-registrar";
import { StorageTranslationCache } from "@lambe/batches/infrastructure/cache/storage-translation-cache";
import {
  TRANSLATE_PORT_NAME,
  type TranslateBatchResponse,
} from "@lambe/batches/infrastructure/messaging/translate-batch.contract";
import {
  respondToTranslateBatch,
  serveTranslatePort,
  unexpectedFailure,
} from "@lambe/batches/infrastructure/messaging/translate-batch.handler";
import { ListInstalledModelsUseCase } from "@lambe/providers/application/use-cases/list-installed-models.use-case";
import { SessionLeaseStore } from "@lambe/providers/infrastructure/chrome/session-lease-store";
import { memoryOf, serverConnector } from "@lambe/providers/infrastructure/provider-factory";
import { createModelKeeper } from "@lambe/providers/model-keeper.module";
import { ChangeSettingsUseCase } from "@lambe/settings/application/use-cases/change-settings.use-case";
import type { PageChange } from "@lambe/settings/domain/settings-change";
import { SecretsStore } from "@lambe/settings/infrastructure/chrome/secrets-store";
import { SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import type { BatchTranslateOptions } from "@lambe/translation/application/ports/batch-translator";
import { WorkerHost } from "../application/worker/sessions/worker-host";
import { AnswerBatchUseCase } from "../application/worker/use-cases/answer-batch.use-case";
import { WarmUpModelUseCase } from "../application/worker/use-cases/warm-up-model.use-case";
import { installSelectionMenu, SELECTION_MENU_ID } from "../infrastructure/chrome/selection-menu";
import {
  currentShortcut,
  SELECTION_COMMAND,
  TOGGLE_COMMAND,
} from "../infrastructure/chrome/shortcut";
import { showUnavailable } from "../infrastructure/chrome/show-unavailable";
import { createLogger, debugSetting } from "../infrastructure/logging/logger";
import type { TabMessage } from "../infrastructure/messaging/tab-messages";
import {
  type OpenOptionsMessage,
  optionsPathOf,
  type WorkerMessage,
  workerMessageSchema,
} from "../infrastructure/messaging/worker-messages";
import { t } from "../presentation/shell/i18n/t";
import { accessRules } from "./adapters/access-rules";
import { savedServer } from "./adapters/saved-server";
import { type WorkerEnv, workerBuilder } from "./worker-builder";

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
  const keeper = createModelKeeper({
    leases: new SessionLeaseStore(chrome.storage.session),
    memoryOf: (target) => memoryOf(target, env),
    currentTarget: async () => (await settings.load()).settings.provider,
    pause: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: env.now,
    log: env.log,
  });

  settings.subscribe(() => keeper.reviewModels.execute());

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

async function activate(
  tabId: number | undefined,
  request: TabMessage = { type: "lambe/toggle" },
): Promise<void> {
  if (tabId === undefined) return;

  const activateTab = new ActivateTabUseCase({
    tabs: tabScripting,
    consent: new ConsentGate(accessRules(settingsStore())),
    openOptions: () => chrome.runtime.openOptionsPage(),
  });

  try {
    const outcome = await activateTab.execute({ tabId, message: request });

    if (outcome !== "unavailable") return;

    await showUnavailable(chrome.action, tabId, {
      unavailable: t("ext.unavailableTitle"),
      idle: t("ext.actionTitle"),
    });
  } catch (cause) {
    console.error("Lambë could not activate the tab.", cause);
  }
}

async function activateActiveTab(request: TabMessage): Promise<void> {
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

async function injectPanels({ tab, documentId }: chrome.runtime.MessageSender): Promise<void> {
  if (tab?.id === undefined || documentId === undefined) return;

  await chrome.scripting.executeScript({
    target: { tabId: tab.id, documentIds: [documentId] },
    files: [PANELS_SCRIPT],
  });
}

async function saveSetting(
  changeSettings: ChangeSettingsUseCase,
  change: PageChange,
): Promise<boolean> {
  const saved = await changeSettings.execute(change);

  if (saved.isFailure) console.warn("Lambë could not save a setting.", saved.getError().code);

  return saved.isSuccess;
}

function serveMessages(env: WorkerEnv, host: WorkerHost): void {
  const settings = settingsStore();
  const changeSettings = new ChangeSettingsUseCase(settings);
  const warmUpModel = new WarmUpModelUseCase(host);
  const listInstalledModels = new ListInstalledModelsUseCase(
    savedServer(settings),
    serverConnector(env),
  );
  const autoTranslateSite = new AutoTranslateSiteUseCase({
    rules: accessRules(settings),
    access: chromeHostAccess,
    askInSettings: (origin) =>
      openOptions({ type: "lambe/open-options", section: "sites", origin }),
  });

  const answer = async (
    message: WorkerMessage,
    sender: chrome.runtime.MessageSender,
  ): Promise<unknown> => {
    switch (message.type) {
      case "lambe/open-options":
        return openOptions(message);
      case "lambe/auto-translate":
        return autoTranslateSite.execute(message.origin);
      case "lambe/installed-models":
        return (await listInstalledModels.execute()).toUndefined();
      case "lambe/load-panels":
        return injectPanels(sender);
      case "lambe/save-setting":
        return saveSetting(changeSettings, message.change);
      case "lambe/shortcut":
        return currentShortcut(chrome.commands);
      case "lambe/warm-up":
        return warmUpModel.execute();
    }
  };

  chrome.runtime.onMessage.addListener((payload, sender, reply) => {
    const message = workerMessageSchema.safeParse(payload);

    if (!message.success) return false;

    void answer(message.data, sender)
      .catch((cause: unknown) => console.error(`Lambë failed on ${message.data.type}.`, cause))
      .then(reply);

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

    void activate(tab?.id, {
      type: "lambe/translate-selection",
      text: selectionText,
    });
  });
}

const COMMAND_REQUESTS: Record<string, TabMessage> = {
  [TOGGLE_COMMAND]: { type: "lambe/toggle" },
  [SELECTION_COMMAND]: { type: "lambe/translate-selection" },
};

function syncScriptRegistrations(): void {
  const settings = settingsStore();
  const syncScripts = new SyncScriptsUseCase({
    rules: accessRules(settings),
    access: chromeHostAccess,
    registrar: chromeScriptRegistrar,
    queue: new SyncQueue(),
  });
  const resync = (): void => {
    void syncScripts.execute();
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
  serveSelectionMenu();

  const env = workerEnv();
  const host = workerHost(env);

  const answerBatch = new AnswerBatchUseCase(host, respondToTranslateBatch);

  serveMessages(env, host);

  const answer = async (
    payload: unknown,
    options: BatchTranslateOptions,
  ): Promise<TranslateBatchResponse> => {
    try {
      const answered = await answerBatch.execute(payload, options);

      return answered.match<TranslateBatchResponse>({
        ok: (response) => response,
        fail: (error) => ({ ok: false, error }),
      });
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
    env.keeper.followTab(port);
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
