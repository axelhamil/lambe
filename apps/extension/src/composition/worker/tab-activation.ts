import type { TabScripting } from "@lambe/access/application/ports/tab-scripting";
import { ConsentGate } from "@lambe/access/application/services/consent-gate";
import { ActivateTabUseCase } from "@lambe/access/application/use-cases/activate-tab.use-case";
import type { SettingsRepository } from "@lambe/settings/application/ports/settings-repository";
import {
  installSelectionMenu,
  SELECTION_MENU_ID,
} from "../../infrastructure/chrome/selection-menu";
import { SELECTION_COMMAND, TOGGLE_COMMAND } from "../../infrastructure/chrome/shortcut";
import { showUnavailable } from "../../infrastructure/chrome/show-unavailable";
import type { TabMessage } from "../../infrastructure/messaging/tab-messages";
import { t } from "../../presentation/shell/i18n/t";
import { accessRules } from "../adapters/access-rules";

type ActivateTab = (tabId: number | undefined, message: TabMessage) => Promise<void>;

const TOGGLE: TabMessage = { type: "lambe/toggle" };

const COMMAND_MESSAGES: Record<string, TabMessage> = {
  [TOGGLE_COMMAND]: TOGGLE,
  [SELECTION_COMMAND]: { type: "lambe/translate-selection" },
};

const tabScripting: TabScripting = {
  sendMessage: (tabId, message) => chrome.tabs.sendMessage(tabId, message),
  injectFiles: async (tabId, files) => {
    await chrome.scripting.executeScript({ target: { tabId }, files });
  },
};

function tabActivator(settings: SettingsRepository): ActivateTab {
  const activateTab = new ActivateTabUseCase({
    tabs: tabScripting,
    consent: new ConsentGate(accessRules(settings)),
    openOptions: () => chrome.runtime.openOptionsPage(),
  });

  return async (tabId, message) => {
    if (tabId === undefined) return;

    try {
      const outcome = await activateTab.execute({ tabId, message });

      if (outcome !== "unavailable") return;

      await showUnavailable(chrome.action, tabId, {
        unavailable: t("ext.unavailableTitle"),
        idle: t("ext.actionTitle"),
      });
    } catch (cause) {
      console.error("Lambë could not activate the tab.", cause);
    }
  };
}

async function activeTabId(): Promise<number | undefined> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    return tab?.id;
  } catch (cause) {
    console.error("Lambë could not find the active tab.", cause);

    return undefined;
  }
}

function serveSelectionMenu(activate: ActivateTab): void {
  const install = (): void => {
    void installSelectionMenu(chrome.contextMenus, t("ext.menuSelection")).catch((cause: unknown) =>
      console.error("Lambë could not add its menu.", cause),
    );
  };

  chrome.runtime.onInstalled.addListener(install);
  chrome.runtime.onStartup.addListener(install);
  chrome.contextMenus.onClicked.addListener(({ menuItemId, selectionText }, tab) => {
    if (menuItemId !== SELECTION_MENU_ID) return;

    void activate(tab?.id, { type: "lambe/translate-selection", text: selectionText });
  });
}

function serveCommands(activate: ActivateTab): void {
  chrome.commands.onCommand.addListener(async (command, tab) => {
    const message = COMMAND_MESSAGES[command];

    if (message === undefined) return;

    await activate(tab?.id ?? (await activeTabId()), message);
  });
}

export function serveTabActivation(settings: SettingsRepository): void {
  const activate = tabActivator(settings);

  serveSelectionMenu(activate);
  serveCommands(activate);
  chrome.action.onClicked.addListener((tab) => void activate(tab.id, TOGGLE));
}
