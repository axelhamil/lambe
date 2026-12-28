import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { defaultSettings, type Settings } from "@lambe/settings/domain/settings";
import { SETTINGS_KEY, SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { fakeStorageArea } from "@lambe/settings/infrastructure/testing/fake-storage-area";
import { fakeRuntimePort } from "@lambe/translation/application/testing/fake-runtime-port";
import { providerError } from "@lambe/translation/domain/contract/provider-error";
import { ContentScriptContext } from "wxt/utils/content-script-context";
import { z } from "zod/mini";
import { answerAsWorker } from "../infrastructure/messaging/testing/fake-worker";
import { HOLD_MS } from "../presentation/pages/passage/passage-hold";
import { t } from "../presentation/shell/i18n/t";
import { startContent } from "./content";
import { installPanels, removePanels } from "./panels/testing/install-panels";

const ORIGIN = "https://news.example";

const extensionApis = { ...chrome };

let ctx: ContentScriptContext;

let deliver: (message: unknown) => boolean = () => false;

const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 40));

function shadow(): ShadowRoot {
  const root = document.querySelector("lambe-dot")?.shadowRoot;

  if (!root) throw new Error("The dot did not mount.");

  return root;
}

const noteShown = (): boolean => document.querySelector("lambe-note") !== null;

const refused = { ok: false, error: providerError("PROVIDER_UNAUTHORIZED", "No key.") };

const requestSchema = z.object({
  requestId: z.string(),
  payload: z.object({
    target: z.string(),
    segments: z.array(z.object({ id: z.string(), markup: z.string() })),
  }),
});

type SentRequest = z.infer<typeof requestSchema>["payload"];

const inCapitals = ({ segments }: SentRequest) => ({
  ok: true,
  outcomes: segments.map(({ id, markup }) => ({
    id,
    status: "translated",
    markup: markup.toUpperCase(),
    fromCache: false,
  })),
});

const startContentWith = async (
  settings: Partial<Settings>,
  answer: (request: SentRequest) => unknown,
) => {
  const { area, changeFromElsewhere } = fakeStorageArea({
    [SETTINGS_KEY]: { ...defaultSettings("fr"), consentAt: 1, ...settings },
  });
  const set = async (next: Record<string, unknown>): Promise<void> =>
    changeFromElsewhere(
      Object.fromEntries(Object.entries(next).map(([key, newValue]) => [key, { newValue }])),
    );
  const connect = mock(() => {
    const port = fakeRuntimePort();

    port.port.postMessage.mockImplementation((message) => {
      const sent = requestSchema.safeParse(message);

      if (!sent.success) return;

      const { requestId, payload } = sent.data;

      queueMicrotask(() => port.deliver({ type: "done", requestId, response: answer(payload) }));
    });

    return port.port;
  });

  Object.assign(chrome, {
    storage: { local: { ...area, set } },
    i18n: { ...extensionApis.i18n, detectLanguage: async () => ({ languages: [] }) },
    runtime: {
      ...extensionApis.runtime,
      connect,
      sendMessage: mock(answerAsWorker),
      onMessage: {
        addListener: (listener: (message: unknown) => boolean) => {
          deliver = listener;
        },
        removeListener: () => {},
      },
    },
  });
  startContent(ctx);
  await settled();

  return connect;
};

const click = async (target: Element | null | undefined): Promise<void> => {
  target?.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
  await settled();
};

class VisibleObserver {
  public constructor(
    private readonly report: (entries: { target: Element; isIntersecting: boolean }[]) => void,
  ) {}

  public observe(target: Element): void {
    queueMicrotask(() => this.report([{ target, isIntersecting: true }]));
  }

  public unobserve(): void {}

  public disconnect(): void {}
}

const BrowserObserver = globalThis.IntersectionObserver;

beforeEach(() => {
  installPanels();
  window.location.href = `${ORIGIN}/story`;
  document.body.innerHTML = "<p>Forks share code with upstream.</p>";
  Object.assign(globalThis, { IntersectionObserver: VisibleObserver });
  Object.assign(document, { elementsFromPoint: () => [] });
  ctx = new ContentScriptContext("content");
});

afterEach(async () => {
  ctx.abort("test over");
  await settled();
  removePanels();
  Object.assign(globalThis, { IntersectionObserver: BrowserObserver });
  Reflect.deleteProperty(document, "elementsFromPoint");
  Object.assign(chrome, extensionApis);
  document.body.replaceChildren();
  document.documentElement.removeAttribute("lang");
  window.location.href = "about:blank";
});

describe("page content", () => {
  test("a_retry_that_fails_on_an_auto_translated_page_shows_the_error_again", async () => {
    await startContentWith(
      { sites: [{ origin: ORIGIN, autoTranslate: true, hideBubble: false }] },
      () => refused,
    );
    const quiet = !noteShown();

    await click(shadow().querySelector("button"));
    const opened = noteShown();
    const retry = [
      ...(document.querySelector("lambe-note")?.shadowRoot?.querySelectorAll("button") ?? []),
    ].find(({ textContent }) => textContent === t("failure.retry"));
    await click(retry);

    expect({ quiet, opened, again: noteShown() }).toEqual({
      quiet: true,
      opened: true,
      again: true,
    });
  });

  test("holding_the_chosen_key_translates_the_pointed_passage_alone_and_again_restores_it", async () => {
    document.body.innerHTML = "<p>Forks share code.</p><p>Branches live inside.</p>";
    Object.assign(document, { elementFromPoint: () => document.querySelector("p") });
    await startContentWith({ passageKey: "shift" }, inCapitals);

    const texts = () => [...document.querySelectorAll("p")].map((p) => p.textContent);
    const hold = async (): Promise<void> => {
      window.dispatchEvent(new MouseEvent("pointermove", { clientX: 0, clientY: 0 }));
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift", bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, HOLD_MS));
      document.body.dispatchEvent(new KeyboardEvent("keyup", { key: "Shift", bubbles: true }));
      await settled();
    };

    await hold();
    const alone = texts();
    await hold();

    expect({ alone, back: texts() }).toEqual({
      alone: ["FORKS SHARE CODE.", "Branches live inside."],
      back: ["Forks share code.", "Branches live inside."],
    });
  });

  test("a_selection_asked_from_the_menu_is_translated_in_a_card_and_leaves_the_page_alone", async () => {
    document.body.innerHTML = "<p>Forks share code.</p>";
    await startContentWith({}, inCapitals);
    document.getSelection()?.selectAllChildren(document.body);
    deliver({ type: "lambe/translate-selection" });
    await settled();
    await settled();

    const card = document.querySelector("lambe-card")?.shadowRoot;

    expect(card?.querySelector("[data-translation]")?.textContent).toBe("FORKS SHARE CODE.");
    expect(document.querySelector("p")?.textContent).toBe("Forks share code.");
  });

  const typeInField = (text: string): HTMLTextAreaElement => {
    const field = document.createElement("textarea");

    field.value = text;
    document.documentElement.lang = "en";
    document.getSelection()?.removeAllRanges();
    document.body.append(field);
    field.focus();
    Object.assign(document, {
      execCommand: (_: string, __: boolean, written: string) => {
        field.setRangeText(written, field.selectionStart, field.selectionEnd, "end");

        return true;
      },
    });

    return field;
  };

  const written = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 150));

  test("the_shortcut_in_a_field_writes_the_translation_and_leaves_the_caret_there", async () => {
    await startContentWith({}, inCapitals);
    const field = typeInField("Merci à tous.\nÀ demain.");

    deliver({ type: "lambe/translate-selection" });
    await written();

    expect(field.value).toBe("MERCI À TOUS.\nÀ DEMAIN.");
    expect(document.activeElement).toBe(field);
    expect(document.querySelector("lambe-card")).toBeNull();
  });

  test("a_field_changed_or_closed_while_waiting_keeps_what_was_typed", async () => {
    await startContentWith({}, inCapitals);
    const field = typeInField("Merci à tous.");

    deliver({ type: "lambe/translate-selection" });
    field.value = "Merci à tous, et bravo.";
    await written();
    const card = document.querySelector("lambe-card")?.shadowRoot;
    const offered = card?.querySelector("[data-translation]")?.textContent;
    const changed = field.value;

    field.focus();
    deliver({ type: "lambe/translate-selection" });
    await Promise.resolve();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await written();

    expect({ offered, changed }).toEqual({
      offered: "MERCI À TOUS.",
      changed: "Merci à tous, et bravo.",
    });
  });

  const texts = (): (string | null)[] =>
    [...document.querySelectorAll("p")].map(({ textContent }) => textContent);

  const pressInPanel = async (label: string): Promise<void> => {
    const pressed = [
      ...(document.querySelector("lambe-panel")?.shadowRoot?.querySelectorAll("button") ?? []),
    ].find(({ textContent }) => textContent === label);

    if (pressed === undefined) throw new Error(`No button ${label} in the panel.`);

    pressed.click();
    await settled();
    await settled();
  };

  const openPanel = async (): Promise<void> => {
    shadow()
      .querySelector("button")
      ?.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    await settled();
  };

  test("a_reply_typed_on_a_translated_page_goes_to_the_language_the_site_wrote", async () => {
    document.body.innerHTML = "<p>Forks share code with the project they come from.</p>";
    await startContentWith({}, ({ segments }) => ({
      ok: true,
      outcomes: segments.map(({ id, markup }) => ({
        id,
        status: "translated",
        markup: markup.startsWith("Forks") ? "Merci de lire ces fourches partagées." : "Thank you.",
        fromCache: false,
      })),
    }));
    Object.assign(chrome.i18n, {
      detectLanguage: async (text: string) => ({
        isReliable: true,
        languages: [{ language: text.includes("Merci") ? "fr" : "en", percentage: 100 }],
      }),
    });
    await openPanel();
    await pressInPanel(t("panel.viewTranslation"));
    const field = typeInField("Merci à toute l'équipe.");
    document.documentElement.lang = "fr";

    deliver({ type: "lambe/translate-selection" });
    await written();
    const reply = field.value;
    await pressInPanel(t("panel.viewOriginal"));

    expect(reply).toBe("Thank you.");
  });

  test("a_new_mode_translates_the_shown_page_again_and_an_original_one_when_asked", async () => {
    let answers = 0;

    await startContentWith({}, ({ segments }) => {
      answers += 1;

      return {
        ok: true,
        outcomes: segments.map(({ id }) => ({
          id,
          status: "translated",
          markup: `Answer ${answers}`,
          fromCache: false,
        })),
      };
    });
    await openPanel();
    await pressInPanel(t("panel.viewTranslation"));
    const first = texts();
    await pressInPanel(t("options.provider.mode.fast"));
    const remade = texts();
    await pressInPanel(t("panel.viewOriginal"));
    await pressInPanel(t("options.provider.mode.quality"));
    const original = texts();
    await pressInPanel(t("panel.viewTranslation"));
    const last = texts();
    await pressInPanel(t("panel.viewOriginal"));

    expect({ first, remade, original, last }).toEqual({
      first: ["Answer 1"],
      remade: ["Answer 2"],
      original: ["Forks share code with upstream."],
      last: ["Answer 3"],
    });
  });

  test("a_glossary_change_translates_the_shown_page_again_only_when_it_concerns_the_site", async () => {
    let requests = 0;

    const connected = await startContentWith({}, (request) => {
      requests += 1;

      return inCapitals(request);
    });
    const store = new SettingsStore(chrome.storage.local, "en");
    const connections = (): number => connected.mock.calls.length;
    const addTerm = async (site: string, term = "fork"): Promise<number> => {
      await store.update((current) => ({
        ...current,
        glossary: [...current.glossary, { term, translation: "", target: "", site }],
      }));
      await settled();

      return requests;
    };

    await addTerm("news.example");
    const untouched = connections();
    await openPanel();
    await pressInPanel(t("panel.viewTranslation"));
    const elsewhere = await addTerm("other.example");
    const here = await addTerm("", "code");
    await pressInPanel(t("panel.viewOriginal"));

    expect({ untouched, elsewhere, here }).toEqual({ untouched: 0, elsewhere: 1, here: 2 });
  });

  test("the_view_is_kept_for_the_next_pages_and_changing_it_asks_the_model_nothing", async () => {
    let requests = 0;

    await startContentWith({}, (request) => {
      requests += 1;

      return inCapitals(request);
    });
    await openPanel();
    await pressInPanel(t("panel.viewBilingual"));
    const both = document.querySelector("p")?.textContent;
    const { settings } = await new SettingsStore(chrome.storage.local, "en").load();
    await pressInPanel(t("panel.viewTranslation"));
    const alone = texts();
    await pressInPanel(t("panel.viewOriginal"));

    expect(both).toContain("Forks share code with upstream.");
    expect(both).toContain("FORKS SHARE CODE WITH UPSTREAM.");
    expect(settings.pageView).toBe("bilingual");
    expect({ alone, original: document.body.innerHTML, requests }).toEqual({
      alone: ["FORKS SHARE CODE WITH UPSTREAM."],
      original: "<p>Forks share code with upstream.</p>",
      requests: 1,
    });
  });

  test("an_updated_extension_gives_the_page_back_as_the_site_wrote_it", async () => {
    await startContentWith({}, inCapitals);
    await openPanel();
    await pressInPanel(t("panel.viewTranslation"));
    const translated = texts();

    ctx.abort("updated");
    await settled();

    expect({ translated, left: texts() }).toEqual({
      translated: ["FORKS SHARE CODE WITH UPSTREAM."],
      left: ["Forks share code with upstream."],
    });
  });

  test("a_language_chosen_in_the_panel_is_for_this_page_and_leaves_the_default", async () => {
    const asked: string[] = [];

    await startContentWith({}, (request) => {
      asked.push(request.target);

      return inCapitals(request);
    });
    await openPanel();
    await pressInPanel(t("panel.viewTranslation"));
    const panel = document.querySelector("lambe-panel")?.shadowRoot;

    panel
      ?.querySelector("[aria-haspopup=menu]")
      ?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await settled();
    await click(
      [...(panel?.querySelectorAll("[role=menuitemradio]") ?? [])].find(
        ({ textContent }) => textContent === "English",
      ),
    );
    await settled();

    const { settings } = await new SettingsStore(chrome.storage.local, "en").load();

    expect({ asked, kept: settings.target }).toEqual({ asked: ["fr", "en"], kept: "fr" });
  });

  test("a_site_hidden_from_the_panel_hides_the_dot_and_keeps_its_other_rule", async () => {
    const site = { origin: ORIGIN, autoTranslate: true, hideBubble: false };

    await startContentWith({ sites: [site] }, inCapitals);
    await openPanel();
    await pressInPanel(t("panel.hideOnSite"));

    const { settings } = await new SettingsStore(chrome.storage.local, "en").load();

    expect(settings.sites).toEqual([{ ...site, hideBubble: true }]);
    expect(shadow().querySelector("button")?.hidden).toBe(true);
    expect(document.querySelector("lambe-panel")).toBeNull();

    await click(shadow().querySelector("button"));
  });

  test("a_site_translated_on_its_own_stops_from_the_panel_and_keeps_its_other_rule", async () => {
    const site = { origin: ORIGIN, autoTranslate: true, hideBubble: true };

    await startContentWith({ sites: [site] }, inCapitals);
    await openPanel();
    await click(document.querySelector("lambe-panel")?.shadowRoot?.querySelector("[role=switch]"));

    const { settings } = await new SettingsStore(chrome.storage.local, "en").load();

    expect(settings.sites).toEqual([{ ...site, autoTranslate: false }]);

    await pressInPanel(t("panel.viewOriginal"));
  });

  test("a_page_asked_from_the_toolbar_says_why_it_failed", async () => {
    await startContentWith({}, () => refused);
    const quiet = !noteShown();

    deliver({ type: "lambe/toggle" });
    await settled();

    expect({ quiet, told: noteShown() }).toEqual({ quiet: true, told: true });
  });

  test("a_mode_that_is_not_installed_is_said_until_the_panel_opens_again", async () => {
    await startContentWith({}, inCapitals);
    Object.assign(chrome.runtime, {
      sendMessage: mock(async (message: { type: string }) =>
        message.type === "lambe/installed-models"
          ? ["translategemma:12b"]
          : answerAsWorker(message),
      ),
    });
    const missing = t("panel.modeMissing", "translategemma:4b");
    const said = (): boolean =>
      document.querySelector("lambe-panel")?.shadowRoot?.textContent?.includes(missing) ?? false;

    await openPanel();
    await pressInPanel(t("options.provider.mode.fast"));
    const atOnce = said();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await settled();
    await openPanel();
    await settled();

    expect({ atOnce, reopened: said() }).toEqual({ atOnce: true, reopened: false });
  });

  test("a_selection_that_failed_is_translated_from_the_retry_of_its_card", async () => {
    let allowed = false;

    await startContentWith({}, (request) => (allowed ? inCapitals(request) : refused));
    deliver({ type: "lambe/translate-selection", text: "Forks share code." });
    await settled();
    await settled();
    const card = () => document.querySelector("lambe-card")?.shadowRoot;
    const retry = [...(card()?.querySelectorAll("button") ?? [])].find(
      ({ textContent }) => textContent === t("failure.retry"),
    );

    allowed = true;
    await click(retry);
    await settled();

    expect(card()?.querySelector("[data-translation]")?.textContent).toBe("FORKS SHARE CODE.");
  });
});
