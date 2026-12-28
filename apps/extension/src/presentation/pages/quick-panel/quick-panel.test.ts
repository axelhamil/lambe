import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { Option } from "@lambe/kernel/option";
import { providerError } from "@lambe/translation/domain/contract/provider-error";
import {
  installPanels,
  removePanels,
  settled,
} from "../../../composition/panels/testing/install-panels";
import { fakeUiText } from "../../shell/i18n/testing/fake-ui-text";
import { mountQuickPanel, type QuickPanel } from "./quick-panel";
import type { QuickPanelState } from "./quick-panel-state";
import { fakePanelActions, PANEL_STATE } from "./testing/fake-quick-panel";

let mounted: QuickPanel | undefined;

function setup(change: Partial<QuickPanelState> = {}) {
  const actions = fakePanelActions();
  const focusDot = mock(() => {});
  const panel = mountQuickPanel({
    actions,
    text: fakeUiText,
    groundAt: () => ({ color: "white", dark: false }),
    dot: { anchor: () => new DOMRect(), focus: focusDot },
  });

  mounted = panel;
  panel.open({ ...PANEL_STATE, ...change });

  return { panel, actions, focusDot };
}

const root = (): ShadowRoot | null | undefined => document.querySelector("lambe-panel")?.shadowRoot;

const find = (selector: string): HTMLElement[] => [
  ...(root()?.querySelectorAll<HTMLElement>(selector) ?? []),
];

const labelOf = (element: Element | null | undefined): string | null | undefined =>
  element?.getAttribute("aria-label") ?? element?.textContent;

const labels = (selector: string): (string | null | undefined)[] => find(selector).map(labelOf);

function control(label: string): HTMLElement {
  const found = find("button, [role^=menuitem]").find((candidate) => labelOf(candidate) === label);

  if (found === undefined) throw new Error(`No control ${label}.`);

  return found;
}

const focused = (): Element | null => root()?.activeElement ?? null;

function key(name: string, shiftKey = false): void {
  focused()?.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: name,
      shiftKey,
      bubbles: true,
      composed: true,
      cancelable: true,
    }),
  );
}

const LANGUAGE_BUTTON = "<panel.translateTo> <fr>";

const openLanguages = async (): Promise<void> => {
  control(LANGUAGE_BUTTON).focus();
  key("Enter");
  await settled();
};

const chosen = (): (string | null | undefined)[] => labels("[role=radio][aria-checked=true]");

const commands = (): string[] =>
  find("input").flatMap((field) => (field instanceof HTMLInputElement ? [field.value] : []));

beforeEach(installPanels);

afterEach(() => {
  mounted?.destroy();
  removePanels();
  document.body.replaceChildren();
});

describe("quick panel", () => {
  test("tab_stays_in_the_panel_and_escape_gives_the_focus_back_to_the_dot", () => {
    const { panel, focusDot } = setup();
    const first = labelOf(focused());

    key("Tab", true);
    const last = labelOf(focused());
    key("Tab");
    const again = labelOf(focused());
    key("Escape");

    expect([first, last, again]).toEqual([LANGUAGE_BUTTON, "<panel.settings>", LANGUAGE_BUTTON]);
    expect(panel.isOpen()).toBe(false);
    expect(focusDot).toHaveBeenCalledTimes(1);
  });

  test("a_click_on_the_page_closes_it_and_a_click_inside_does_not", () => {
    const { panel } = setup();
    const press = (target: Element): boolean => {
      target.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true }));

      return panel.isOpen();
    };

    expect([press(control("<panel.settings>")), press(document.body)]).toEqual([true, false]);
  });

  test("a_language_is_chosen_from_the_keyboard_and_the_panel_stays_open", async () => {
    const { panel, actions } = setup();

    await openLanguages();
    const start = labelOf(focused());
    key("ArrowDown");
    key("Enter");
    await settled();

    expect(start).toBe("<fr>");
    expect(actions.translateTo.mock.calls.map(([language]) => language.value)).toEqual(["en"]);
    expect(panel.isOpen()).toBe(true);
  });

  test("escape_in_the_languages_closes_only_the_languages", async () => {
    const { panel } = setup();

    await openLanguages();
    const opened = find("[role=menu]").length;
    key("Escape");
    await settled();

    expect([opened, find("[role=menu]").length, panel.isOpen()]).toEqual([1, 0, true]);
  });

  test("choosing_the_view_already_shown_does_not_leave_it", () => {
    const { panel, actions } = setup();

    panel.render({ ...PANEL_STATE, view: { kind: "translated" } });
    control("<panel.viewTranslation>").click();
    const kept = actions.toggleView.mock.calls.length + actions.chooseView.mock.calls.length;
    control("<panel.viewOriginal>").click();

    expect([kept, actions.toggleView.mock.calls.length]).toEqual([0, 1]);
  });

  test("the_bilingual_view_is_offered_where_it_works_and_shown_as_the_one_in_use", () => {
    const { panel, actions } = setup();

    control("<panel.viewBilingual>").click();
    panel.render({ ...PANEL_STATE, view: { kind: "translated" }, pageView: "bilingual" });
    const inUse = chosen();
    panel.render({ ...PANEL_STATE, offersBilingual: false });

    expect(actions.chooseView.mock.calls).toEqual([["bilingual"]]);
    expect(inUse).toContain("<panel.viewBilingual>");
    expect(labels("[role=radio]")).not.toContain("<panel.viewBilingual>");
  });

  test("a_control_that_goes_away_leaves_the_focus_in_the_panel", () => {
    const { panel } = setup();

    control("<panel.viewOriginal>").focus();
    panel.render({
      ...PANEL_STATE,
      view: { kind: "error", error: providerError("PROVIDER_UNREACHABLE", "Down.") },
    });

    expect(focused()?.getAttribute("role")).toBe("dialog");
  });

  test("the_modes_are_for_ollama_and_another_model_is_named_instead", () => {
    const { panel } = setup();
    const ollama = chosen();

    panel.render({ ...PANEL_STATE, model: { kind: "ollama", model: "gemma3:12b" } });
    const other = { chosen: chosen(), text: find("[data-slot=field-description]")[0]?.textContent };
    panel.render({ ...PANEL_STATE, model: { kind: "openai-compatible", model: "gpt-x" } });

    expect(ollama).toContain("<options.provider.mode.quality>");
    expect(other.chosen).toEqual(["<panel.viewOriginal>"]);
    expect(other.text).toContain("<panel.otherModel gemma3:12b>");
    expect(labels("[role=radio]")).not.toContain("<options.provider.mode.fast>");
    expect(find("[role=dialog]")[0]?.textContent).toContain("gpt-x");
  });

  test("a_missing_model_gives_the_command_whether_it_was_asked_or_in_use", () => {
    const { panel } = setup({ mode: { asked: Option.none(), missing: Option.some("fast") } });
    const asked = commands();

    panel.render({
      ...PANEL_STATE,
      view: { kind: "error", error: providerError("PROVIDER_MODEL_MISSING", "Missing.") },
    });

    expect([asked, commands()]).toEqual([
      ["ollama pull translategemma:4b"],
      ["ollama pull translategemma:12b"],
    ]);
  });

  test("the_menus_left_out_can_be_translated_only_when_there_are_some", () => {
    const { panel, actions } = setup();
    const without = labels("button");

    panel.render({ ...PANEL_STATE, menusLeftOut: true });
    control("<panel.translateMenus>").click();

    expect(without).not.toContain("<panel.translateMenus>");
    expect(actions.translateMenus).toHaveBeenCalledTimes(1);
  });
});
