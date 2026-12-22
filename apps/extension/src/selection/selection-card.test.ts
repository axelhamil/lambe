import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { providerError } from "@lambe/translation/domain/provider/provider-error";
import { fakeUiText } from "../i18n/testing/fake-ui-text";
import { type CardSelection, mountSelectionCard, type SelectionCard } from "./selection-card";

let host: HTMLElement;

let shadow: ShadowRoot;

let card: SelectionCard;

const deps = {
  text: fakeUiText,
  groundAt: () => ({ color: "rgb(255, 255, 255)", dark: false }),
  copy: mock(async () => true),
  retry: mock(() => {}),
  openSettings: mock(() => {}),
  onClose: mock(() => {}),
};

const selection: CardSelection = {
  language: { code: "fr", name: "French" },
  box: () => ({ left: 0, top: 0, bottom: 0 }),
};

const labels = (): (string | null)[] =>
  [...shadow.querySelectorAll(".card-actions button")].map((button) => button.textContent);

const press = (label: string): void =>
  [...shadow.querySelectorAll<HTMLButtonElement>("button")]
    .find(({ textContent }) => textContent === label)
    ?.click();

const isOpen = (): boolean => shadow.querySelector<HTMLElement>(".card")?.hidden === false;

beforeEach(() => {
  mock.clearAllMocks();
  host = document.createElement("div");
  document.body.replaceChildren(host);
  shadow = host.attachShadow({ mode: "open" });
  card = mountSelectionCard(shadow, deps);
});

afterEach(() => {
  card.destroy();
  document.body.replaceChildren();
});

describe("selection card", () => {
  test("replace_is_offered_only_where_the_text_can_be_written", () => {
    card.open(selection);
    card.render({ kind: "translated", text: "Bonjour", untranslated: 0 });
    const onPage = labels();
    card.open({ ...selection, replace: async () => true });
    card.render({ kind: "translated", text: "Bonjour", untranslated: 0 });

    expect({ onPage, inField: labels() }).toEqual({
      onPage: ["<common.copy>"],
      inField: ["<card.replace>", "<common.copy>"],
    });
  });

  test("a_field_changed_meanwhile_keeps_the_card_and_says_so", async () => {
    card.open({ ...selection, replace: async () => false });
    card.render({ kind: "translated", text: "Bonjour", untranslated: 0 });
    press("<card.replace>");
    await Promise.resolve();
    await Promise.resolve();

    expect(isOpen()).toBe(true);
    expect(shadow.querySelector("[role=status]")?.textContent).toBe("<card.replaceFailed>");
  });

  test("escape_closes_the_card_and_not_what_is_behind_it", () => {
    const behind = mock(() => {});

    document.addEventListener("keydown", behind);
    card.open(selection);
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
    document.removeEventListener("keydown", behind);

    expect({ open: isOpen(), closed: deps.onClose.mock.calls.length }).toEqual({
      open: false,
      closed: 1,
    });
    expect(behind).not.toHaveBeenCalled();
  });

  test("a_failure_offers_what_repairs_it", () => {
    card.open(selection);
    card.render({ kind: "error", error: providerError("PROVIDER_UNAUTHORIZED", "No key.") });

    expect(labels()).toEqual(["<failure.settings>", "<failure.retry>"]);
  });

  test("the_translation_is_announced_once_complete", () => {
    card.open(selection);
    card.render({ kind: "translating", text: "Bon" });
    const writing = shadow.querySelector("[role=status]")?.textContent;
    card.render({ kind: "translated", text: "Bonjour", untranslated: 0 });

    expect(writing).toBe("<card.translating>");
    expect(shadow.querySelector("[role=status]")?.textContent?.trim()).toBe("Bonjour");
  });

  test("a_text_already_in_the_language_does_not_leave_the_card_busy", () => {
    card.open(selection);
    card.render({ kind: "translating", text: "" });
    card.render({ kind: "nothing-to-translate" });

    expect(shadow.querySelector("[aria-busy=true]")).toBeNull();
  });
});
