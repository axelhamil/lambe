import { AutoTranslateSiteUseCase } from "@lambe/access/application/use-cases/auto-translate-site.use-case";
import { PANELS_SCRIPT } from "@lambe/access/domain/extension-scripts";
import { chromeHostAccess } from "@lambe/access/infrastructure/chrome/chrome-host-access";
import { ListInstalledModelsUseCase } from "@lambe/providers/application/use-cases/list-installed-models.use-case";
import { serverConnector } from "@lambe/providers/infrastructure/provider-factory";
import type { SettingsRepository } from "@lambe/settings/application/ports/settings-repository";
import { ChangeSettingsUseCase } from "@lambe/settings/application/use-cases/change-settings.use-case";
import type { PageChange } from "@lambe/settings/domain/settings-change";
import type { WorkerHost } from "../../application/worker/sessions/worker-host";
import { WarmUpModelUseCase } from "../../application/worker/use-cases/warm-up-model.use-case";
import { currentShortcut } from "../../infrastructure/chrome/shortcut";
import {
  type OpenOptionsMessage,
  optionsPathOf,
  type WorkerMessage,
  workerMessageSchema,
} from "../../infrastructure/messaging/worker-messages";
import { accessRules } from "../adapters/access-rules";
import { savedServer } from "../adapters/saved-server";
import type { WorkerEnv } from "./worker-builder";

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

export interface MessagesDeps {
  env: WorkerEnv;
  host: WorkerHost;
  settings: SettingsRepository;
}

export function serveMessages({ env, host, settings }: MessagesDeps): void {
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
