import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { answerVideoQuestions } from "@lambe/captions/infrastructure/youtube/player/player-video-relay";
import { YOUTUBE_SELECTORS } from "@lambe/captions/infrastructure/youtube/surface/youtube-selectors";
import { TIMEDTEXT_EVENT } from "@lambe/captions/infrastructure/youtube/timedtext/timedtext-relay";
import { defaultSettings } from "@lambe/settings/domain/settings";
import { SETTINGS_KEY, SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { fakeStorageArea } from "@lambe/settings/infrastructure/testing/fake-storage-area";
import { fakeRuntimePort } from "@lambe/translation/application/testing/fake-runtime-port";
import { providerError } from "@lambe/translation/domain/contract/provider-error";
import { ContentScriptContext } from "wxt/utils/content-script-context";
import { answerAsWorker } from "../infrastructure/messaging/testing/fake-worker";
import { CAPTION_PANEL_TAG } from "../presentation/captions/player/controls-lift";
import { t } from "../presentation/shell/i18n/t";
import { installPanels, removePanels } from "./panels/testing/install-panels";
import { startYoutube } from "./youtube";

const YOUTUBE_FIXTURES = "../../../../packages/translation/fixtures/youtube";

const fixture = (name: string): string =>
  readFileSync(new URL(`${YOUTUBE_FIXTURES}/${name}`, import.meta.url), "utf8");

const PLAYER_PAGE = fixture("watch-player.html");

const TRACK = JSON.stringify({
  url: "https://www.youtube.com/api/timedtext?v=dQw4w9WgXcQ&lang=en&fmt=json3",
  body: fixture("manual-en.json3.json"),
});

const extensionApis = { ...chrome };

let ctx: ContentScriptContext;

function element(selector: string): HTMLElement {
  const found = document.querySelector(selector);

  if (!(found instanceof HTMLElement)) throw new Error(`fixture lacks ${selector}`);

  return found;
}

function video(): HTMLVideoElement {
  const found = element(YOUTUBE_SELECTORS.video);

  if (!(found instanceof HTMLVideoElement)) throw new Error("fixture video is not a video");

  return found;
}

const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 20));

async function toggle(): Promise<void> {
  element(".lambe-ytp-button").click();
  await settled();
}

async function openSettingsFromTheNotice(): Promise<void> {
  const notice = element("lambe-failure-notice").shadowRoot;

  notice
    ?.querySelector("[data-slot=alert-description] button")
    ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await settled();
}

async function comeBack(): Promise<void> {
  window.dispatchEvent(new Event("focus"));
  await settled();
}

const startOnVideo = async () => {
  const { area } = fakeStorageArea({ [SETTINGS_KEY]: defaultSettings("fr") });
  const ports: ReturnType<typeof fakeRuntimePort>[] = [];
  const connect = mock(() => {
    const port = fakeRuntimePort();

    ports.push(port);

    return port.port;
  });

  Object.assign(chrome, {
    storage: { local: area },
    runtime: { ...extensionApis.runtime, id: "lambe", connect, sendMessage: mock(answerAsWorker) },
  });
  startYoutube(ctx);
  await settled();

  const refuse = async (): Promise<void> => {
    const port = ports.at(-1);

    port?.deliver({
      type: "done",
      requestId: "1",
      response: { ok: false, error: providerError("PROVIDER_UNAUTHORIZED", "No key.") },
    });
    await settled();
  };
  const openPorts = (): number =>
    ports.filter(({ port }) => port.disconnect.mock.calls.length === 0).length;

  const reloadExtension = async (): Promise<void> => {
    Object.assign(chrome.runtime, { id: undefined });
    area.onChanged.removeListener = () => {
      throw new Error("Extension context invalidated.");
    };
    ctx.abort("Lambë was updated or removed");
    await settled();
  };

  return { refuse, openPorts, reloadExtension };
};

beforeEach(() => {
  installPanels();
  window.location.href = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
  document.body.innerHTML = new DOMParser().parseFromString(
    PLAYER_PAGE,
    "text/html",
  ).body.innerHTML;
  element(YOUTUBE_SELECTORS.subtitlesButton).setAttribute("aria-pressed", "true");
  ctx = new ContentScriptContext("youtube");
});

afterEach(async () => {
  ctx.abort("test over");
  await settled();
  removePanels();
  Object.assign(chrome, extensionApis);
  document.body.replaceChildren();
  window.location.href = "about:blank";
});

describe("youtube captions", () => {
  test("a_failure_frees_the_model_until_a_new_try_really_starts", async () => {
    const { refuse, openPorts } = await startOnVideo();

    document.dispatchEvent(new CustomEvent(TIMEDTEXT_EVENT, { detail: TRACK }));
    await toggle();

    expect(openPorts()).toBe(1);

    await refuse();

    expect(openPorts()).toBe(0);

    await openSettingsFromTheNotice();
    await comeBack();

    expect(openPorts()).toBe(1);
  });

  test("captions_turned_off_from_a_failure_never_wake_the_model_again", async () => {
    const { refuse, openPorts } = await startOnVideo();

    document.dispatchEvent(new CustomEvent(TIMEDTEXT_EVENT, { detail: TRACK }));
    await toggle();
    await refuse();
    await openSettingsFromTheNotice();
    await toggle();
    await comeBack();

    expect(openPorts()).toBe(0);
  });

  test("a_reloaded_extension_gives_the_player_back_to_youtube", async () => {
    const { reloadExtension } = await startOnVideo();
    const player = element(YOUTUBE_SELECTORS.player);

    document.dispatchEvent(new CustomEvent(TIMEDTEXT_EVENT, { detail: TRACK }));
    await toggle();

    expect(player.classList.contains(YOUTUBE_SELECTORS.nativeHiddenClass)).toBe(true);

    await reloadExtension();
    video().currentTime = 5;
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "n" }));

    expect(document.querySelector("lambe-captions")).toBeNull();
    expect(player.classList.contains(YOUTUBE_SELECTORS.nativeHiddenClass)).toBe(false);
    expect(video().currentTime).toBe(5);
  });

  test("a_background_and_a_channel_chosen_in_the_player_are_kept", async () => {
    const channelId = "UCAuUUnT6oDeKwE6v1NGQxug";

    Object.assign(element(YOUTUBE_SELECTORS.player), {
      getPlayerResponse: () => ({
        videoDetails: { videoId: "dQw4w9WgXcQ", channelId, author: "TED" },
      }),
    });
    answerVideoQuestions(document);
    await startOnVideo();
    element(".lambe-ytp-button").dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, cancelable: true }),
    );
    await settled();

    const choose = async (name: string): Promise<void> => {
      [
        ...(document
          .querySelector(CAPTION_PANEL_TAG)
          ?.shadowRoot?.querySelectorAll<HTMLElement>("[role=radio], [role=switch]") ?? []),
      ]
        .find((control) => control.getAttribute("aria-label") === name)
        ?.click();
      await settled();
    };

    await choose(t("youtube.background.full"));
    await choose(t("youtube.start.channel"));

    const { settings } = await new SettingsStore(chrome.storage.local, "en").load();

    expect(settings.captionStyle.background).toBe("full");
    expect(settings.captionStart).toEqual({
      always: false,
      channels: [{ id: channelId, name: "TED" }],
    });
  });

  test("the_panel_offers_the_channel_of_the_video_open_now", async () => {
    answerVideoQuestions(document);
    await startOnVideo();
    Object.assign(element(YOUTUBE_SELECTORS.player), {
      getPlayerResponse: () => ({
        videoDetails: {
          videoId: "dQw4w9WgXcQ",
          channelId: "UCAuUUnT6oDeKwE6v1NGQxug",
          author: "TED",
        },
      }),
    });

    element(".lambe-ytp-button").dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, cancelable: true }),
    );
    await settled();
    const switches = [
      ...(document
        .querySelector(CAPTION_PANEL_TAG)
        ?.shadowRoot?.querySelectorAll("[role=switch]") ?? []),
    ].map((control) => control.getAttribute("aria-label"));

    expect(switches).toContain(t("youtube.start.channel"));
  });
});
