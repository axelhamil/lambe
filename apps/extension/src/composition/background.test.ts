import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { defaultSettings } from "@lambe/settings/domain/settings";
import type { PageChange } from "@lambe/settings/domain/settings-change";
import { SETTINGS_KEY, SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { fakeStorageArea } from "@lambe/settings/infrastructure/testing/fake-storage-area";
import { SELECTION_MENU_ID } from "../infrastructure/chrome/selection-menu";
import { SELECTION_COMMAND, TOGGLE_COMMAND } from "../infrastructure/chrome/shortcut";
import { startBackground } from "./background";

type Listener = (...args: unknown[]) => void;

const extensionApis = { ...chrome };

const API_NAMES = ["action", "commands", "contextMenus", "permissions", "scripting", "tabs"];

const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));

function fakeEvent() {
  const listeners: Listener[] = [];

  return {
    addListener: (listener: Listener) => void listeners.push(listener),
    fire: async (...args: unknown[]): Promise<void> => {
      for (const listener of listeners) listener(...args);

      await settled();
    },
  };
}

const startWorker = () => {
  const events = {
    installed: fakeEvent(),
    icon: fakeEvent(),
    command: fakeEvent(),
    menu: fakeEvent(),
    message: fakeEvent(),
  };
  const sendMessage = mock(async (_tabId: number, _message: unknown) => {});
  const openOptionsPage = mock(async () => {});
  const { area } = fakeStorageArea({ [SETTINGS_KEY]: { ...defaultSettings("fr"), consentAt: 1 } });

  Object.assign(chrome, {
    storage: { local: area, session: area },
    runtime: {
      ...extensionApis.runtime,
      onInstalled: events.installed,
      onStartup: fakeEvent(),
      onMessage: events.message,
      onConnect: fakeEvent(),
      openOptionsPage,
    },
    action: { onClicked: events.icon },
    commands: { onCommand: events.command },
    contextMenus: { onClicked: events.menu, removeAll: async () => {}, create: () => {} },
    permissions: {
      onAdded: fakeEvent(),
      onRemoved: fakeEvent(),
      getAll: async () => ({ origins: [] }),
    },
    scripting: { getRegisteredContentScripts: async () => [] },
    tabs: { sendMessage },
  });
  startBackground();

  return { events, sendMessage, openOptionsPage, area };
};

beforeEach(() => {
  mock.clearAllMocks();
});

afterEach(() => {
  for (const name of API_NAMES) Reflect.deleteProperty(chrome, name);

  Object.assign(chrome, extensionApis);
});

describe("background", () => {
  test("the_icon_both_shortcuts_and_the_menu_each_send_their_request_to_the_tab", async () => {
    const { events, sendMessage } = startWorker();

    await events.icon.fire({ id: 1 });
    await events.command.fire(TOGGLE_COMMAND, { id: 2 });
    await events.command.fire(SELECTION_COMMAND, { id: 3 });
    await events.menu.fire({ menuItemId: SELECTION_MENU_ID, selectionText: "Forks" }, { id: 4 });

    expect(sendMessage.mock.calls).toEqual([
      [1, { type: "lambe/toggle" }],
      [2, { type: "lambe/toggle" }],
      [3, { type: "lambe/translate-selection" }],
      [4, { type: "lambe/translate-selection", text: "Forks" }],
    ]);
  });

  test("the_settings_open_after_the_first_install_and_not_after_an_update", async () => {
    const { events, openOptionsPage } = startWorker();

    await events.installed.fire({ reason: "update" });
    const afterUpdate = openOptionsPage.mock.calls.length;
    await events.installed.fire({ reason: "install" });

    expect({ afterUpdate, afterInstall: openOptionsPage.mock.calls.length }).toEqual({
      afterUpdate: 0,
      afterInstall: 1,
    });
  });

  test("two_tabs_that_save_at_the_same_moment_both_keep_their_setting", async () => {
    const { events, area } = startWorker();
    const reply = mock((_saved: unknown) => {});
    const save = (change: PageChange): Promise<void> =>
      events.message.fire({ type: "lambe/save-setting", change }, {}, reply);

    await Promise.all([
      save({ kind: "page-view", pageView: "bilingual" }),
      save({ kind: "dot-place", dotPlace: { side: "left", height: 0.1 } }),
    ]);

    const { settings } = await new SettingsStore(area, "en").load();

    expect(reply.mock.calls).toEqual([[true], [true]]);
    expect(settings).toMatchObject({
      pageView: "bilingual",
      dotPlace: { side: "left", height: 0.1 },
    });
  });
});
