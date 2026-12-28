import { describe, expect, mock, test } from "bun:test";
import { EventBus } from "@lambe/kernel/event-bus";
import { Option } from "@lambe/kernel/option";
import { ReceiveSettingsUseCase } from "@lambe/settings/application/use-cases/receive-settings.use-case";
import { defaultSettings, type Settings } from "@lambe/settings/domain/settings";
import { SettingsInUse } from "@lambe/settings/domain/settings-in-use/settings-in-use.aggregate";
import { followPageSettings } from "../follow-page-settings";
import type { PageDot } from "../ports/page-dot";
import type { ShownPage } from "../ports/shown-page";
import { PageRequests } from "../services/page-requests";
import { ModeChoice } from "../sessions/mode-choice";
import { PageVisit } from "../sessions/page-visit";
import { ActivatePageUseCase } from "./activate-page.use-case";
import { HideDotUseCase } from "./hide-dot.use-case";
import { RetryPageUseCase } from "./retry-page.use-case";
import { TogglePageUseCase } from "./toggle-page.use-case";
import { TranslatePageToUseCase } from "./translate-page-to.use-case";

const ORIGIN = "https://news.example";

const settingsWith = (change: Partial<Settings> = {}): Settings => ({
  ...defaultSettings("en"),
  consentAt: 1,
  target: "fr",
  bubbleEverywhere: false,
  ...change,
});

const ruleOf = (rule: { autoTranslate?: boolean; hideBubble?: boolean }): Partial<Settings> => ({
  sites: [{ origin: ORIGIN, autoTranslate: false, hideBubble: false, ...rule }],
});

function visiting({ consented = true } = {}) {
  let translated = false;
  const targets: string[] = [];
  const toggle = mock(async () => {
    translated = !translated;
  });
  const retry = mock(async () => {});
  const page: ShownPage = {
    isOriginal: () => !translated,
    isTranslated: () => translated,
    leavesTextOut: () => false,
    brief: () => {
      throw new Error("No brief is read here.");
    },
    warmUp: () => {},
    open: async () => {},
    toggle,
    retranslate: async () => {},
    translateMenus: async () => {},
    retry,
    outdate: () => {},
    changeTarget: (target) => void targets.push(target.value),
    changeView: () => {},
    passageAt: () => Option.none(),
    togglePassage: () => {},
  };
  const shown: boolean[] = [];
  const reminders: string[] = [];
  const dot: PageDot = {
    place: () => {},
    show: (isVisible) => void shown.push(isVisible),
    refresh: () => {},
    remindShortcut: (shortcut) => void reminders.push(shortcut),
  };
  const openSettings = mock(() => {});
  const save = async (): Promise<boolean> => true;
  const events = new EventBus();
  const settingsInUse = new SettingsInUse();
  const receiveSettings = new ReceiveSettingsUseCase(settingsInUse, events);
  const visit = new PageVisit(ORIGIN, settingsInUse);
  const requests = new PageRequests({
    visit,
    page: Promise.resolve(page),
    consent: { isOpen: async () => consented },
    settings: { open: openSettings },
  });
  const reactions: Promise<void>[] = [];

  followPageSettings({
    events,
    visit,
    choice: new ModeChoice(() => {}),
    requests,
    page,
    dot,
    passageHold: { follow: () => {} },
    declaredLanguage: () => "en",
    shortcut: async () => "Alt+T",
    run: (reaction) => void reactions.push(reaction),
  });

  const follow = async (settings: Settings): Promise<void> => {
    receiveSettings.execute(settings);
    await Promise.all(reactions);
  };

  return {
    follow,
    activate: new ActivatePageUseCase({ visit, requests, dot: Promise.resolve(dot) }),
    hideDot: new HideDotUseCase({ origin: ORIGIN, visit, save }),
    retryPage: new RetryPageUseCase(visit, requests),
    togglePage: new TogglePageUseCase(requests),
    translateTo: new TranslatePageToUseCase({ visit, requests, save }),
    openSettings,
    reminders,
    retry,
    shown,
    targets,
    toggle,
  };
}

describe("what the reader does on a page", () => {
  test("without_consent_the_dot_opens_the_settings_and_translates_nothing", async () => {
    const page = visiting({ consented: false });

    await page.togglePage.execute();

    expect(page.toggle).not.toHaveBeenCalled();
    expect(page.openSettings).toHaveBeenCalledTimes(1);
  });

  test("retrying_an_original_page_leaves_it_original", async () => {
    const page = visiting();

    await page.retryPage.execute();

    expect(page.retry).not.toHaveBeenCalled();
  });

  test("an_activated_page_shows_and_keeps_its_dot_on_a_site_without_rule", async () => {
    const page = visiting();

    await page.follow(settingsWith());
    await page.activate.execute();
    await page.follow(settingsWith({ target: "de" }));

    expect(page.shown).toEqual([false, true, true]);
  });

  test("a_page_put_back_to_its_original_is_not_translated_again_by_its_site_rule", async () => {
    const page = visiting();
    const settings = settingsWith(ruleOf({ autoTranslate: true }));

    await page.follow(settings);
    await page.togglePage.execute();
    await page.follow(settings);

    expect(page.toggle).toHaveBeenCalledTimes(2);
  });

  test("a_language_chosen_for_the_page_outlives_a_settings_change", async () => {
    const page = visiting();

    await page.follow(settingsWith());
    await page.translateTo.execute("es");
    await page.follow(settingsWith({ target: "de" }));

    expect(page.targets.at(-1)).toBe("es");
  });

  test("the_shortcut_is_recalled_once_and_only_by_the_page_that_hid_its_dot", async () => {
    const page = visiting();
    const elsewhere = visiting();
    const hidden = settingsWith(ruleOf({ hideBubble: true }));

    await page.hideDot.execute();

    for (const tab of [page, elsewhere, page]) await tab.follow(hidden);

    expect(page.reminders).toEqual(["Alt+T"]);
    expect(elsewhere.reminders).toEqual([]);
  });
});
