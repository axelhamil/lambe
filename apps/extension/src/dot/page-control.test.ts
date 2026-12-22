import { afterEach, describe, expect, mock, test } from "bun:test";
import type { ViewState } from "@lambe/translation/application/view-state";
import { providerError } from "@lambe/translation/domain/provider/provider-error";
import { fakeUiText } from "../i18n/testing/fake-ui-text";
import { mountPageControl } from "./page-control";

const SITE = "https://news.example";

const failure = (code: "PROVIDER_UNREACHABLE" | "PROVIDER_MODEL_MISSING"): ViewState => ({
  kind: "error",
  error: providerError(code, "Failed.", { baseUrl: "http://localhost:11434" }),
});

function setup() {
  const host = document.createElement("div");

  document.body.append(host);

  const shadow = host.attachShadow({ mode: "open" });
  const deps = {
    actions: {
      translateTo: mock(() => {}),
      autoTranslateSite: mock(() => {}),
      hideOnSite: mock(() => {}),
      retry: mock(() => {}),
      translateMenus: mock(() => {}),
      chooseLanguage: mock(() => {}),
      openSettings: mock(() => {}),
    },
    menu: () => ({
      origin: SITE,
      siteRule: { origin: SITE, autoTranslate: false, hideBubble: false },
      languages: [],
      menusLeftOut: false,
    }),
    onReach: mock(() => {}),
    onToggle: mock(() => {}),
    onRetranslate: mock(() => {}),
    onPlace: mock(() => {}),
    groundAt: () => ({ color: "white", dark: false }),
    text: fakeUiText,
  };
  const control = mountPageControl(shadow, deps);
  control.show(true);

  const button = shadow.querySelector("button");
  const note = shadow.querySelector<HTMLElement>(".note");

  if (button === null || note === null) throw new Error("The control did not mount.");

  const click = (): void => {
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
  };
  const labels = (): (string | null)[] =>
    [...note.querySelectorAll("button")].map(({ textContent }) => textContent);
  const press = (label: string): void =>
    [...shadow.querySelectorAll("button")].find((found) => found.textContent === label)?.click();
  const openMenu = (): void => {
    button.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  };

  return { control, deps, button, note, click, labels, press, openMenu, shadow };
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("page control", () => {
  test("a_click_on_a_failed_page_shows_the_remedy_instead_of_toggling", () => {
    const { control, deps, note, click, labels, press } = setup();

    control.render(failure("PROVIDER_UNREACHABLE"), false);
    const quiet = note.hidden;
    click();

    expect(quiet).toBe(true);
    expect(note.hidden).toBe(false);
    expect(note.querySelector("[role=alert]")?.textContent).toBe(
      "No model server at http://localhost:11434.",
    );
    expect(labels()).toEqual(["<failure.retry>", ""]);
    expect(deps.onToggle).not.toHaveBeenCalled();

    press("<failure.retry>");

    expect(deps.actions.retry).toHaveBeenCalledTimes(1);
    expect(note.hidden).toBe(true);
  });

  test("a_missing_model_offers_the_settings_first_then_a_retry", () => {
    const { control, deps, click, labels, press } = setup();

    control.render(failure("PROVIDER_MODEL_MISSING"), false);
    click();

    expect(labels()).toEqual(["<failure.settings>", "<failure.retry>", ""]);

    press("<failure.settings>");

    expect(deps.actions.openSettings).toHaveBeenCalledTimes(1);
  });

  test("a_failure_the_user_asked_for_shows_its_remedy_until_the_page_translates_again", () => {
    const { control, note } = setup();

    control.render({ kind: "translating" }, true);
    control.render(failure("PROVIDER_UNREACHABLE"), true);
    const shown = !note.hidden;
    control.render({ kind: "translating" }, true);

    expect(shown).toBe(true);
    expect(note.hidden).toBe(true);
  });

  test("a_page_with_missing_passages_says_so_and_can_retry_them_from_the_note_or_the_menu", () => {
    const { control, deps, note, press, openMenu } = setup();

    control.render({ kind: "translating" }, true);
    control.render({ kind: "translated", untranslated: 2 }, true);

    expect(note.querySelector("[role=status]")?.textContent).toBe("<note.untranslated 2>");

    press("<failure.retry>");
    openMenu();
    press("<menu.retryUntranslated 2>");

    expect(deps.actions.retry).toHaveBeenCalledTimes(2);
  });

  test("the_shortcut_reminder_shows_once_the_dot_is_hidden", () => {
    const { control, note } = setup();

    control.show(false);
    control.remindShortcut("Alt+L");
    const withKey = note.querySelector("p")?.textContent;
    control.remindShortcut("");

    expect(withKey).toBe("<note.hidden Alt+L>");
    expect(note.querySelector("p")?.textContent).toBe("<note.hiddenWithoutShortcut>");
  });

  test("the_control_hides_only_while_a_video_is_fullscreen", () => {
    const { shadow } = setup();
    const player = document.createElement("div");
    const show = (element: Element | null): boolean => {
      Object.defineProperty(document, "fullscreenElement", { configurable: true, value: element });
      document.dispatchEvent(new Event("fullscreenchange"));

      return shadow.host.hasAttribute("data-video-fullscreen");
    };

    const withoutVideo = show(player);
    player.append(document.createElement("video"));

    expect([withoutVideo, show(player), show(null)]).toEqual([false, true, false]);
  });

  test("escape_closes_the_note_and_gives_the_focus_back", () => {
    const { control, button, note, click, shadow } = setup();

    control.render(failure("PROVIDER_UNREACHABLE"), false);
    click();
    note.querySelector("button")?.focus();
    shadow.activeElement?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );

    expect(note.hidden).toBe(true);
    expect(shadow.activeElement).toBe(button);
  });
});
