import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { providerError } from "@lambe/translation/domain/contract/provider-error";
import {
  installPanels,
  removePanels,
  settled,
} from "../../composition/panels/testing/install-panels";
import { fakeUiText } from "../shell/i18n/testing/fake-ui-text";
import { type CardSelection, mountSelectionCard, type SelectionCard } from "./selection-card";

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

const find = <T extends Element = HTMLElement>(selector: string): T[] => [
  ...(document.querySelector("lambe-card")?.shadowRoot?.querySelectorAll<T>(selector) ?? []),
];

const labels = (): (string | null)[] =>
  find("[data-slot=card-footer] button").map((button) => button.textContent);

const press = (label: string): void =>
  find("button")
    .find(({ textContent }) => textContent === label)
    ?.click();

const status = (): string | null | undefined => find("[role=status]")[0]?.textContent;

const isOpen = (): boolean => find("[role=dialog]").length > 0;

beforeEach(() => {
  mock.clearAllMocks();
  installPanels();
  card = mountSelectionCard(deps);
});

afterEach(() => {
  card.destroy();
  removePanels();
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
    await settled();

    expect(isOpen()).toBe(true);
    expect(status()).toBe("<card.replaceFailed>");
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

  test("the_translation_is_announced_once_complete", async () => {
    card.open(selection);
    card.render({ kind: "translating", text: "Bon" });
    await settled();
    const writing = status();
    card.render({ kind: "translated", text: "Bonjour", untranslated: 0 });
    await settled();

    expect(writing).toBe("<card.translating>");
    expect(status()).toBe("Bonjour");
  });

  test("a_text_already_in_the_language_does_not_leave_the_card_busy", () => {
    card.open(selection);
    card.render({ kind: "translating", text: "" });
    card.render({ kind: "nothing-to-translate" });

    expect(find("[aria-busy=true]")).toEqual([]);
  });
});
