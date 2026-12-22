import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { YOUTUBE_SELECTORS } from "@lambe/translation/infrastructure/youtube/youtube-selectors";
import { fakeUiText } from "../i18n/testing/fake-ui-text";
import type { CaptionStyle } from "../settings/caption-style";
import { mountCaptionPanel } from "./caption-panel";
import { CAPTION_PANEL_TAG } from "./controls-lift";

const FIXTURE = readFileSync(
  new URL("../../../../packages/translation/fixtures/youtube/watch-player.html", import.meta.url),
  "utf8",
);

function element(selector: string): HTMLElement {
  const found = document.querySelector(selector);

  if (!(found instanceof HTMLElement)) throw new Error(`fixture lacks ${selector}`);

  return found;
}

function steps(): HTMLInputElement[] {
  const root = document.querySelector(CAPTION_PANEL_TAG)?.shadowRoot;

  return [...(root?.querySelectorAll("input") ?? [])];
}

function chosen(): string[] {
  return steps()
    .filter((step) => step.checked)
    .map((step) => step.getAttribute("aria-label") ?? "");
}

const mountOpen = () => {
  const onChange = mock((_change: Partial<CaptionStyle>) => {});
  const onToggle = mock((_open: boolean) => {});
  const panel = mountCaptionPanel(document, { onChange, onToggle }, fakeUiText);

  panel.render({ size: "large", background: "none" });
  panel.toggle(element(YOUTUBE_SELECTORS.subtitlesButton));

  return { panel, onChange, onToggle };
};

beforeEach(() => {
  document.body.innerHTML = new DOMParser().parseFromString(FIXTURE, "text/html").body.innerHTML;
});

afterEach(() => {
  document.body.replaceChildren();
});

describe("caption panel", () => {
  test("it_opens_in_the_player_on_the_current_style_and_reports_a_choice", () => {
    const { panel, onChange } = mountOpen();

    expect(element(CAPTION_PANEL_TAG).parentElement).toBe(element(YOUTUBE_SELECTORS.player));
    expect(chosen()).toEqual(["<youtube.size.large>", "<youtube.background.none>"]);

    steps()
      .find((step) => step.getAttribute("aria-label") === "<youtube.background.full>")
      ?.click();

    expect(onChange.mock.calls).toEqual([[{ background: "full" }]]);

    panel.destroy();

    expect(document.querySelector(CAPTION_PANEL_TAG)).toBeNull();
  });

  test("its_keys_stay_out_of_youtube_and_escape_returns_to_the_opener", () => {
    const { panel, onToggle } = mountOpen();
    const shortcuts = mock(() => {});
    const press = (key: string): void => {
      steps()[0]?.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true, composed: true, cancelable: true }),
      );
    };

    document.addEventListener("keydown", shortcuts);
    press("k");
    press("ArrowRight");
    press("Escape");
    document.removeEventListener("keydown", shortcuts);

    expect(shortcuts).not.toHaveBeenCalled();
    expect(document.querySelector(CAPTION_PANEL_TAG)).toBeNull();
    expect(document.activeElement).toBe(element(YOUTUBE_SELECTORS.subtitlesButton));
    expect(onToggle.mock.calls).toEqual([[true], [false]]);

    panel.destroy();
  });

  test("a_click_on_the_video_closes_it_without_pausing", () => {
    const { panel } = mountOpen();
    const pause = mock(() => {});
    const video = element(YOUTUBE_SELECTORS.video);

    video.addEventListener("click", pause);
    video.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));

    expect(document.querySelector(CAPTION_PANEL_TAG)).toBeNull();
    expect(pause).not.toHaveBeenCalled();

    video.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));

    expect(pause).toHaveBeenCalledTimes(1);

    panel.destroy();
  });
});
