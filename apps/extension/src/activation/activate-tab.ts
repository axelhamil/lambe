import { TOGGLE_MESSAGE, type ToggleMessage } from "../messaging/toggle.contract";
import type { TranslateSelectionMessage } from "../messaging/translate-selection.contract";
import { PAGE_SCRIPT } from "../permissions";
import type { SettingsStore } from "../settings/settings-store";
import { hasConsent } from "./consent-gate";

export interface TabScripting {
  sendMessage(tabId: number, message: unknown): Promise<unknown>;
  injectFiles(tabId: number, files: string[]): Promise<void>;
}

export type TabRequest = ToggleMessage | TranslateSelectionMessage;

export type ActivationOutcome = "delivered" | "injected" | "needs-consent" | "unavailable";

interface ActivationDeps {
  tabs: TabScripting;
  settings: SettingsStore;
  openOptions(): Promise<void>;
}

export interface ActionBadge {
  setBadgeText(details: { tabId: number; text: string }): Promise<void>;
  setTitle(details: { tabId: number; title: string }): Promise<void>;
}

interface UnavailableTitles {
  unavailable: string;
  idle: string;
}

const MISSING_RECEIVER = "Receiving end does not exist";

const UNAVAILABLE_MS = 3000;

function isMissingReceiver(cause: unknown): boolean {
  return cause instanceof Error && cause.message.includes(MISSING_RECEIVER);
}

async function delivered(tabs: TabScripting, tabId: number, request: TabRequest): Promise<boolean> {
  try {
    await tabs.sendMessage(tabId, request);

    return true;
  } catch (cause) {
    if (isMissingReceiver(cause)) return false;

    throw cause;
  }
}

async function injectThenDeliver(
  tabs: TabScripting,
  tabId: number,
  request: TabRequest,
): Promise<ActivationOutcome> {
  try {
    await tabs.injectFiles(tabId, [PAGE_SCRIPT]);
    await tabs.sendMessage(tabId, request);

    return "injected";
  } catch {
    return "unavailable";
  }
}

export async function activateTab(
  deps: ActivationDeps,
  tabId: number,
  request: TabRequest = TOGGLE_MESSAGE,
): Promise<ActivationOutcome> {
  if (!(await hasConsent(deps.settings))) {
    await deps.openOptions();

    return "needs-consent";
  }

  try {
    if (await delivered(deps.tabs, tabId, request)) return "delivered";
  } catch {
    return "unavailable";
  }

  return injectThenDeliver(deps.tabs, tabId, request);
}

export async function showUnavailable(
  action: ActionBadge,
  tabId: number,
  titles: UnavailableTitles,
): Promise<void> {
  await action.setBadgeText({ tabId, text: "!" });
  await action.setTitle({ tabId, title: titles.unavailable });

  setTimeout(() => {
    void action.setBadgeText({ tabId, text: "" }).catch(() => undefined);
    void action.setTitle({ tabId, title: titles.idle }).catch(() => undefined);
  }, UNAVAILABLE_MS);
}
