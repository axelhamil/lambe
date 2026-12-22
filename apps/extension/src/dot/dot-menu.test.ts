import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { menuActions } from "../composition/menu-actions";
import { fakeUiText } from "../i18n/testing/fake-ui-text";
import { installPanels, removePanels, settled } from "../panels/testing/install-panels";
import { defaultSettings, type Settings } from "../settings/settings";
import { SETTINGS_KEY, SettingsStore } from "../settings/settings-store";
import { fakeStorageArea } from "../settings/testing/fake-storage-area";
import { type DotMenu, mountDotMenu } from "./dot-menu";
import { type Dot, mountDot } from "./dot-view";
import type { MenuActions, MenuState } from "./menu-state";

const SITE = "https://news.example";

const language = (code: string): LanguageCode => LanguageCode.create(code).getValue();

const MENU_STATE: MenuState = {
  origin: SITE,
  siteRule: { origin: SITE, autoTranslate: false, hideBubble: false },
  languages: [language("de"), language("en"), language("fr")],
  untranslated: 0,
  menusLeftOut: false,
};

function fakeActions(): MenuActions {
  return {
    translateTo: mock(() => {}),
    autoTranslateSite: mock(() => {}),
    hideOnSite: mock(() => {}),
    retry: mock(() => {}),
    translateMenus: mock(() => {}),
    chooseLanguage: mock(() => {}),
    openSettings: mock(() => {}),
  };
}

let mountedMenu: DotMenu | undefined;

function setup(actions: MenuActions = fakeActions()) {
  const host = document.createElement("div");

  document.body.append(host);

  const shadow = host.attachShadow({ mode: "open" });
  const groundAt = () => ({ color: "white", dark: false });
  const menu: DotMenu = mountDotMenu({
    actions,
    text: fakeUiText,
    groundAt,
    focusDot: () => dot.focus(),
  });

  mountedMenu = menu;

  const dot: Dot = mountDot(
    shadow,
    {
      onReach: () => {},
      onSingle: () => {},
      onDouble: () => {},
      onMenu: (anchor) => menu.open(anchor, MENU_STATE),
      onMove: () => {},
      onPlace: () => {},
    },
    fakeUiText,
    groundAt,
  );
  const button = shadow.querySelector<HTMLButtonElement>("button.dot");

  if (button === null) throw new Error("The dot did not mount.");

  dot.show(true);

  return { shadow, menu, button, actions };
}

const menuRoot = (): ShadowRoot | null | undefined =>
  document.querySelector("lambe-menu")?.shadowRoot;

const items = (): HTMLElement[] => [
  ...(menuRoot()?.querySelectorAll<HTMLElement>("[role^=menuitem]") ?? []),
];

const focused = (): Element | null => menuRoot()?.activeElement ?? null;

const focusedIndex = (): number => items().findIndex((item) => item.isSameNode(focused()));

function item(label: string): HTMLElement {
  const found = items().find((candidate) => candidate.textContent === label);

  if (found === undefined) throw new Error(`No menu item ${label}.`);

  return found;
}

function rightClick(target: HTMLElement): MouseEvent {
  const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, composed: true });

  target.dispatchEvent(event);

  return event;
}

function key(target: Element | null, name: string): void {
  target?.dispatchEvent(
    new KeyboardEvent("keydown", { key: name, bubbles: true, composed: true, cancelable: true }),
  );
}

const isOpen = (): boolean => items().length > 0;

const consented = (change: Partial<Settings> = {}): Settings => ({
  ...defaultSettings("en"),
  consentAt: 1,
  target: "fr",
  ...change,
});

function wired() {
  const storage = fakeStorageArea({ [SETTINGS_KEY]: consented() });
  const translateWith = mock((_language: LanguageCode) => {});
  const sendToWorker = mock((_message: unknown) => {});
  const actions = {
    ...fakeActions(),
    ...menuActions({
      origin: SITE,
      settings: new SettingsStore(storage.area, "en"),
      translateWith,
      sendToWorker,
    }),
  };

  return { storage, translateWith, sendToWorker, ...setup(actions) };
}

beforeEach(installPanels);

afterEach(() => {
  mountedMenu?.destroy();
  removePanels();
  document.body.replaceChildren();
});

describe("dot menu", () => {
  test("right_click_opens_the_menu_without_the_page_context_menu", () => {
    const { button } = setup();
    const pageListener = mock(() => {});

    document.addEventListener("contextmenu", pageListener);

    const event = rightClick(button);

    document.removeEventListener("contextmenu", pageListener);

    expect(event.defaultPrevented).toBe(true);
    expect(pageListener).not.toHaveBeenCalled();
    expect(isOpen()).toBe(true);
    expect(focusedIndex()).toBe(0);
  });

  test("escape_closes_and_returns_focus_to_the_dot", () => {
    const { shadow, button } = setup();

    rightClick(button);
    key(focused(), "Escape");

    expect(isOpen()).toBe(false);
    expect(shadow.activeElement === button).toBe(true);
  });

  test("arrow_keys_move_between_items", async () => {
    const { button } = setup();

    rightClick(button);

    key(focused(), "ArrowDown");
    await settled();

    expect(focusedIndex()).toBe(1);

    key(focused(), "ArrowUp");
    await settled();
    key(focused(), "ArrowUp");
    await settled();

    expect(focusedIndex()).toBe(items().length - 1);
  });

  test("outside_click_closes", () => {
    const { button } = setup();

    rightClick(button);
    item("<menu.settings>").dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true, composed: true }),
    );

    expect(isOpen()).toBe(true);

    document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));

    expect(isOpen()).toBe(false);
  });

  test("hide_on_site_saves_the_rule_and_closes", async () => {
    const { button, storage } = wired();

    rightClick(button);
    item("<menu.hideOnSite>").click();
    await settled();

    const { settings } = await new SettingsStore(storage.area, "en").load();

    expect(settings.sites).toEqual([{ origin: SITE, autoTranslate: false, hideBubble: true }]);
    expect(isOpen()).toBe(false);
  });

  test("translate_to_uses_a_page_scoped_target", async () => {
    const { button, storage, translateWith } = wired();

    rightClick(button);
    item(new Intl.DisplayNames(undefined, { type: "language" }).of("de") ?? "de").click();
    await settled();

    const { settings } = await new SettingsStore(storage.area, "en").load();

    expect(translateWith.mock.calls.map(([chosen]) => chosen.value)).toEqual(["de"]);
    expect(settings.target).toBe("fr");
    expect(settings.recentTargets).toEqual(["de"]);
  });

  test("auto_translate_asks_the_worker_to_open_the_sites_section", () => {
    const { button, sendToWorker } = wired();

    rightClick(button);
    item("<menu.autoTranslateSite>").click();

    expect(sendToWorker.mock.calls).toEqual([
      [{ type: "lambe/open-options", section: "sites", origin: SITE }],
    ]);
  });

  test("menus_left_out_of_the_page_can_be_translated_from_the_menu", () => {
    const { menu, actions } = setup();

    menu.open(new DOMRect(), MENU_STATE);
    const withoutThem = items().map(({ textContent }) => textContent);
    menu.open(new DOMRect(), { ...MENU_STATE, menusLeftOut: true });
    item("<menu.translateMenus>").click();

    expect(withoutThem).not.toContain("<menu.translateMenus>");
    expect(actions.translateMenus).toHaveBeenCalledTimes(1);
  });

  test("labels_come_from_the_catalog", () => {
    const { button } = setup();

    rightClick(button);

    const labels = items().map((candidate) => candidate.textContent);

    expect(menuRoot()?.querySelector("[role=menu]")?.getAttribute("aria-label")).toBe(
      "<menu.label>",
    );
    expect(labels).toContain("<menu.moreLanguages>");
    expect(labels).toContain("<menu.autoTranslateSite>");
    expect(labels).toContain("<menu.hideOnSite>");
    expect(labels).toContain("<menu.settings>");
  });
});
