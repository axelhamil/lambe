import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { Option } from "@lambe/kernel/option";
import { YOUTUBE_SELECTORS } from "@lambe/translation/infrastructure/youtube/youtube-selectors";
import { fakeUiText } from "../i18n/testing/fake-ui-text";
import type { CaptionStyle } from "../settings/caption-style";
import { mountCaptionPanel } from "./caption-panel";
import type { Direction } from "./caption-place";
import { CAPTION_PANEL_TAG, FAILURE_NOTICE_TAG } from "./controls-lift";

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

function button(label: string): HTMLButtonElement {
  const root = document.querySelector(CAPTION_PANEL_TAG)?.shadowRoot;
  const found = [...(root?.querySelectorAll("button") ?? [])].find(
    (candidate) => (candidate.getAttribute("aria-label") ?? candidate.textContent) === label,
  );

  if (found === undefined) throw new Error(`panel lacks ${label}`);

  return found;
}

function userClick(target: Element): void {
  const click = new MouseEvent("click", { bubbles: true, composed: true });

  Object.defineProperty(click, "isTrusted", { value: true });
  target.dispatchEvent(click);
}

const mountOpen = () => {
  const onChange = mock((_change: Partial<CaptionStyle>) => {});
  const onToggle = mock((_open: boolean) => {});
  const onNudge = mock((_direction: Direction) => {});
  const onHome = mock(() => {});
  const onStartAlways = mock((_on: boolean) => {});
  const onStartChannel = mock((_on: boolean) => {});
  const onTranscript = mock((_opener: HTMLElement) => {});
  const events = {
    onChange,
    onToggle,
    onNudge,
    onHome,
    onStartAlways,
    onStartChannel,
    onTranscript,
  };
  const panel = mountCaptionPanel(document, events, fakeUiText);

  panel.render({ size: "large", background: "none" });
  panel.toggle(element(YOUTUBE_SELECTORS.subtitlesButton));

  return { panel, ...events };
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

  test("the_transcript_takes_the_place_of_the_panel", () => {
    const { panel, onTranscript } = mountOpen();

    panel.showTranscriptOpen(true);
    button("<youtube.transcript.hideLabel>").click();

    expect(document.querySelector(CAPTION_PANEL_TAG)).toBeNull();
    expect(onTranscript.mock.calls).toEqual([[element(YOUTUBE_SELECTORS.subtitlesButton)]]);

    panel.destroy();
  });

  test("a_click_on_the_video_closes_it_without_pausing", () => {
    const { panel } = mountOpen();
    const pause = mock(() => {});
    const video = element(YOUTUBE_SELECTORS.video);

    video.addEventListener("click", pause);
    userClick(video);

    expect(document.querySelector(CAPTION_PANEL_TAG)).toBeNull();
    expect(pause).not.toHaveBeenCalled();

    userClick(video);

    expect(pause).toHaveBeenCalledTimes(1);

    panel.destroy();
  });

  test("a_click_made_by_a_script_leaves_it_open", () => {
    const { panel } = mountOpen();

    element(YOUTUBE_SELECTORS.subtitlesButton).click();
    element(".ytp-settings-button").click();

    expect(document.querySelector(CAPTION_PANEL_TAG)).not.toBeNull();

    panel.destroy();
  });

  test("a_click_on_the_failure_notice_closes_it_and_still_counts", () => {
    const { panel } = mountOpen();
    const notice = document.createElement(FAILURE_NOTICE_TAG);
    const onRetry = mock(() => {});

    notice.addEventListener("click", onRetry);
    element(YOUTUBE_SELECTORS.player).append(notice);
    userClick(notice);

    expect(document.querySelector(CAPTION_PANEL_TAG)).toBeNull();
    expect(onRetry).toHaveBeenCalledTimes(1);

    panel.destroy();
  });

  test("another_video_closes_it", () => {
    const { panel, onToggle } = mountOpen();

    document.dispatchEvent(new Event(YOUTUBE_SELECTORS.navigateFinishEvent));

    expect(document.querySelector(CAPTION_PANEL_TAG)).toBeNull();
    expect(onToggle.mock.calls).toEqual([[true], [false]]);

    panel.destroy();
  });

  test("the_captions_move_with_its_arrows_by_click_or_by_key", () => {
    const { panel, onNudge } = mountOpen();

    button("<youtube.position.left>").click();
    button("<youtube.position.left>").dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true }),
    );

    expect(onNudge.mock.calls).toEqual([["left"], ["up"]]);

    panel.destroy();
  });

  test("the_way_back_shows_only_once_the_captions_have_moved", () => {
    const { panel, onHome } = mountOpen();
    const reset = button("<youtube.position.reset>");

    expect(reset.hidden).toBe(true);

    panel.render({ size: "large", background: "none", place: { x: 0.2, y: 0.1 } });

    expect(reset.hidden).toBe(false);

    reset.click();

    expect(onHome).toHaveBeenCalledTimes(1);

    panel.destroy();
  });

  test("the_automatic_start_is_chosen_for_every_video_or_for_a_known_channel", () => {
    const { panel, onStartAlways, onStartChannel } = mountOpen();
    const box = (label: string): HTMLInputElement | undefined =>
      steps().find((step) => step.getAttribute("aria-label") === label);
    const channel = box("<youtube.start.channel>");
    const always = box("<youtube.start.always>");

    panel.renderStart({ always: false, channel: Option.none() });

    expect(channel?.parentElement?.hidden).toBe(true);

    panel.renderStart({ always: false, channel: Option.some(true) });

    expect([channel?.parentElement?.hidden, channel?.checked, always?.checked]).toEqual([
      false,
      true,
      false,
    ]);

    channel?.click();
    always?.click();

    expect(onStartChannel.mock.calls).toEqual([[false]]);
    expect(onStartAlways.mock.calls).toEqual([[true]]);

    panel.destroy();
  });
});
