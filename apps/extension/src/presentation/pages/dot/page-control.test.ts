import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { providerError } from "@lambe/translation/domain/contract/provider-error";
import type { ViewState } from "@lambe/translation/domain/state/view-state";
import {
  installPanels,
  removePanels,
  settled,
} from "../../../composition/panels/testing/install-panels";
import { fakeUiText } from "../../shell/i18n/testing/fake-ui-text";
import { fakePanelActions, PANEL_STATE } from "../quick-panel/testing/fake-quick-panel";
import { mountPageControl, type PageControl } from "./page-control";

const failure = (code: "PROVIDER_UNREACHABLE" | "PROVIDER_MODEL_MISSING"): ViewState => ({
  kind: "error",
  error: providerError(code, "Failed.", { baseUrl: "http://localhost:11434" }),
});

let mountedControl: PageControl | undefined;

function setup() {
  const host = document.createElement("div");

  document.body.append(host);

  const shadow = host.attachShadow({ mode: "open" });
  const deps = {
    actions: fakePanelActions(),
    panel: () => PANEL_STATE,
    onOpen: mock(() => {}),
    onReach: mock(() => {}),
    onRetranslate: mock(() => {}),
    onPlace: mock(() => {}),
    groundAt: () => ({ color: "white", dark: false }),
    text: fakeUiText,
  };
  const mounted = mountPageControl(shadow, deps);

  mountedControl = mounted;
  mounted.show(true);

  const button = shadow.querySelector("button");

  if (button === null) throw new Error("The control did not mount.");

  const find = (selector: string): HTMLElement[] =>
    [...document.querySelectorAll("lambe-note, lambe-panel")].flatMap((panel) => [
      ...(panel.shadowRoot?.querySelectorAll<HTMLElement>(selector) ?? []),
    ]);
  const click = (): void => {
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
  };
  const labels = (): (string | null)[] => find("button").map(({ textContent }) => textContent);
  const press = (label: string): void =>
    find("button")
      .find((found) => found.textContent === label)
      ?.click();
  const noted = (): string | null | undefined =>
    find("[data-slot=alert-description] p")[0]?.textContent;
  const openPanel = (): void => {
    button.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  };

  return { control: mounted, deps, button, find, noted, click, labels, press, openPanel, shadow };
}

beforeEach(installPanels);

afterEach(() => {
  mountedControl?.destroy();
  removePanels();
  document.body.replaceChildren();
});

describe("page control", () => {
  test("a_click_on_a_failed_page_shows_the_remedy_instead_of_toggling", () => {
    const { control, deps, find, noted, click, labels, press } = setup();

    control.render(failure("PROVIDER_UNREACHABLE"), false);
    const quiet = noted() === undefined;
    click();

    expect(quiet).toBe(true);
    expect(noted()).toBeDefined();
    expect(find("[role=alert]")[0]?.textContent).toBe("No model server at http://localhost:11434.");
    expect(labels()).toEqual(["<failure.retry>", ""]);
    expect(deps.actions.toggleView).not.toHaveBeenCalled();

    press("<failure.retry>");

    expect(deps.actions.retry).toHaveBeenCalledTimes(1);
    expect(noted()).toBeUndefined();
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
    const { control, noted } = setup();

    control.render({ kind: "translating" }, true);
    control.render(failure("PROVIDER_UNREACHABLE"), true);
    const shown = noted() !== undefined;
    control.render({ kind: "translating" }, true);

    expect(shown).toBe(true);
    expect(noted()).toBeUndefined();
  });

  test("a_page_with_missing_passages_says_so_and_can_retry_them_from_the_note_or_the_panel", async () => {
    const { control, deps, find, press, openPanel } = setup();

    control.render({ kind: "translating" }, true);
    control.render({ kind: "translated", untranslated: 2 }, true);

    await settled();

    expect(find("[role=status]")[0]?.textContent).toBe("<note.untranslated 2>");

    press("<failure.retry>");
    openPanel();
    press("<failure.retry>");

    expect(deps.actions.retry).toHaveBeenCalledTimes(2);
  });

  test("a_failure_shows_in_the_open_panel_instead_of_a_note_over_it", () => {
    const { control, deps, find, openPanel, press } = setup();

    openPanel();
    control.render(failure("PROVIDER_UNREACHABLE"), true);

    expect(document.querySelector("lambe-note")).toBeNull();
    expect(find("[role=alert]")[0]?.textContent).toBe("No model server at http://localhost:11434.");

    press("<failure.retry>");

    expect(deps.actions.retry).toHaveBeenCalledTimes(1);
  });

  test("the_shortcut_reminder_shows_once_the_dot_is_hidden", () => {
    const { control, noted } = setup();

    control.show(false);
    control.remindShortcut("Alt+L");
    const withKey = noted();
    control.remindShortcut("");

    expect(withKey).toBe("<note.hidden Alt+L>");
    expect(noted()).toBe("<note.hiddenWithoutShortcut>");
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
    const { button, control, find, noted, click, shadow } = setup();

    control.render(failure("PROVIDER_UNREACHABLE"), false);
    click();
    find("button")[0]?.focus();
    find("button")[0]?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }),
    );

    expect(noted()).toBeUndefined();
    expect(shadow.activeElement === button).toBe(true);
  });
});
