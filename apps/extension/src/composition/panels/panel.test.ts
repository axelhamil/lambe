import { afterEach, describe, expect, mock, test } from "bun:test";
import { mountSelectionCard } from "../../presentation/selection/selection-card";
import { fakeUiText } from "../../presentation/shell/i18n/testing/fake-ui-text";
import { installPanels, removePanels, settled } from "./testing/install-panels";

const card = () =>
  mountSelectionCard({
    text: fakeUiText,
    groundAt: () => ({ color: "white", dark: false }),
    copy: async () => true,
    retry: () => {},
    openSettings: () => {},
    onClose: () => {},
  });

const selection = { language: { code: "fr", name: "French" }, box: () => undefined };

const shownText = (): string | null | undefined =>
  document.querySelector("lambe-card")?.shadowRoot?.querySelector("[data-translation]")
    ?.textContent;

afterEach(() => {
  removePanels();
  Reflect.deleteProperty(chrome.runtime, "sendMessage");
});

describe("panel", () => {
  test("the_panels_load_once_when_one_opens_and_it_shows_the_latest_state", async () => {
    const sendMessage = mock(async (_message: unknown) => {
      await settled();
      installPanels();
    });
    const shown = card();

    Object.assign(chrome.runtime, { sendMessage });
    const before = sendMessage.mock.calls.length;
    shown.open(selection);
    shown.render({ kind: "translating", text: "Bon" });
    shown.render({ kind: "translated", text: "Bonjour", untranslated: 0 });
    await settled();
    await settled();

    expect(before).toBe(0);
    expect(sendMessage.mock.calls).toEqual([[{ type: "lambe/load-panels" }]]);
    expect(shownText()).toBe("Bonjour");

    shown.destroy();
  });

  test("a_panel_closed_while_it_loads_stays_closed", async () => {
    const shown = card();

    Object.assign(chrome.runtime, {
      sendMessage: async () => {
        await settled();
        installPanels();
      },
    });
    shown.open(selection);
    shown.close();
    await settled();
    await settled();

    expect(document.querySelector("lambe-card")).toBeNull();

    shown.destroy();
  });
});
