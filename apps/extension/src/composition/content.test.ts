import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { providerError } from "@lambe/translation/domain/provider/provider-error";
import { ContentScriptContext } from "wxt/utils/content-script-context";
import { t } from "../i18n/t";
import { fakeRuntimePort } from "../messaging/testing/fake-runtime-port";
import { defaultSettings } from "../settings/settings";
import { SETTINGS_KEY } from "../settings/settings-store";
import { fakeStorageArea } from "../settings/testing/fake-storage-area";
import { startContent } from "./content";

const ORIGIN = "https://news.example";

const extensionApis = { ...chrome };

let ctx: ContentScriptContext;

const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 40));

function shadow(): ShadowRoot {
  const root = document.querySelector("lambe-dot")?.shadowRoot;

  if (!root) throw new Error("The dot did not mount.");

  return root;
}

const noteShown = (): boolean => shadow().querySelector<HTMLElement>(".note")?.hidden === false;

const startOnAutoTranslatedSite = async () => {
  const { area } = fakeStorageArea({
    [SETTINGS_KEY]: {
      ...defaultSettings("fr"),
      consentAt: 1,
      sites: [{ origin: ORIGIN, autoTranslate: true, hideBubble: false }],
    },
  });
  const connect = mock(() => {
    const port = fakeRuntimePort();

    port.port.postMessage.mockImplementation((message) => {
      if (typeof message !== "object" || message === null || !("requestId" in message)) return;

      queueMicrotask(() =>
        port.deliver({
          type: "done",
          requestId: message.requestId,
          response: { ok: false, error: providerError("PROVIDER_UNAUTHORIZED", "No key.") },
        }),
      );
    });

    return port.port;
  });

  Object.assign(chrome, {
    storage: { local: area },
    i18n: { ...extensionApis.i18n, detectLanguage: async () => ({ languages: [] }) },
    runtime: {
      ...extensionApis.runtime,
      connect,
      sendMessage: mock(async () => {}),
      onMessage: { addListener: () => {}, removeListener: () => {} },
    },
  });
  startContent(ctx);
  await settled();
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
  window.location.href = `${ORIGIN}/story`;
  document.body.innerHTML = "<p>Forks share code with upstream.</p>";
  Object.assign(globalThis, { IntersectionObserver: VisibleObserver });
  Object.assign(document, { elementsFromPoint: () => [] });
  ctx = new ContentScriptContext("content");
});

afterEach(async () => {
  ctx.abort("test over");
  await settled();
  Object.assign(globalThis, { IntersectionObserver: BrowserObserver });
  Reflect.deleteProperty(document, "elementsFromPoint");
  Object.assign(chrome, extensionApis);
  document.body.replaceChildren();
  window.location.href = "about:blank";
});

describe("page content", () => {
  test("a_retry_that_fails_on_an_auto_translated_page_shows_the_error_again", async () => {
    await startOnAutoTranslatedSite();
    const quiet = !noteShown();

    await click(shadow().querySelector("button"));
    const opened = noteShown();
    const retry = [...shadow().querySelectorAll(".note button")].find(
      ({ textContent }) => textContent === t("failure.retry"),
    );
    await click(retry);

    expect({ quiet, opened, again: noteShown() }).toEqual({
      quiet: true,
      opened: true,
      again: true,
    });
  });
});
