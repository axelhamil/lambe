import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import type { CaptionViewState as ViewState } from "@lambe/captions/application/caption-view-state";
import type { CaptionFileFormat } from "@lambe/captions/domain/export/caption-file";
import type { Transcript, TranscriptLine } from "@lambe/captions/domain/export/transcript";
import { VideoId } from "@lambe/captions/domain/sentence/value-objects/video-id.vo";
import { YOUTUBE_SELECTORS } from "@lambe/captions/infrastructure/youtube/surface/youtube-selectors";
import { Option } from "@lambe/kernel/option";
import { providerError } from "@lambe/translation/domain/contract/provider-error";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import {
  installPanels,
  removePanels,
  settled,
} from "../../../composition/panels/testing/install-panels";
import { fakeUiText } from "../../shell/i18n/testing/fake-ui-text";
import { TRANSCRIPT_TAG } from "../player/controls-lift";
import { mountTranscriptPanel, type TranscriptPanel } from "./transcript-panel";

const FIXTURE = readFileSync(
  new URL(
    "../../../../../../packages/translation/fixtures/youtube/watch-player.html",
    import.meta.url,
  ),
  "utf8",
);

const TRANSLATED: ViewState = { kind: "translated" };

const events = {
  onSeek: mock((_ms: number) => {}),
  onToggle: mock((_open: boolean) => {}),
  download: mock((_format: CaptionFileFormat) => {}),
  start: mock(() => {}),
  retry: mock(() => {}),
  settings: mock(() => {}),
  translateAll: mock(() => {}),
  stop: mock(() => {}),
};

let panel: TranscriptPanel;

const line = (
  second: number,
  text: string,
  status: TranscriptLine["status"] = "translated",
): TranscriptLine => ({ startMs: second * 1000, endMs: second * 1000 + 900, text, status });

const LINES = [
  line(0, "Bonjour à tous."),
  line(10, "L’été arrive."),
  line(3725, "It ends here.", "pending"),
];

const transcriptOf = (lines: TranscriptLine[], change: Partial<Transcript> = {}): Transcript => ({
  videoId: VideoId.create("dQw4w9WgXcQ").getValue(),
  source: LanguageCode.create("en").getValue(),
  target: LanguageCode.create("fr").getValue(),
  lines,
  finishing: false,
  ...change,
});

function element(selector: string): HTMLElement {
  const found = document.querySelector(selector);

  if (!(found instanceof HTMLElement)) throw new Error(`fixture lacks ${selector}`);

  return found;
}

function shadow(): ShadowRoot {
  const root = document.querySelector(TRANSCRIPT_TAG)?.shadowRoot;

  if (!root) throw new Error("the transcript is closed");

  return root;
}

const rows = (): HTMLLIElement[] => [...shadow().querySelectorAll("li")];

const shownTexts = (): (string | null | undefined)[] =>
  rows().map((row) => row.querySelector("[data-words]")?.textContent);

const currentText = (): string | null | undefined =>
  shadow().querySelector("[aria-current] [data-words]")?.textContent;

const footer = (): string | null | undefined =>
  shadow().querySelector("[data-footer] p")?.textContent;

const FOOTER_ACTION = "[data-footer] button";
const FINISH = "[role=group] button";
const ANYWAY = "[role=group] button:last-child";
const SRT = "[data-format=srt]";
const RESUME = "[data-resume]";

const question = (): Element | null => shadow().querySelector("[role=group] > p");

const act = (selector: string): void => {
  const button = shadow().querySelector(selector);

  if (!(button instanceof HTMLButtonElement)) throw new Error(`no ${selector}`);

  button.click();
};

function type(query: string): void {
  const field = shadow().querySelector("input");

  if (field === null) throw new Error("no search field");

  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(field, query);
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

function press(target: Element | null | undefined, key: string): void {
  target?.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, composed: true, cancelable: true }),
  );
}

function play(seconds: number): void {
  const video = element(YOUTUBE_SELECTORS.video);

  if (video instanceof HTMLVideoElement) video.currentTime = seconds;

  video.dispatchEvent(new Event("timeupdate"));
}

beforeEach(() => {
  installPanels();
  document.body.innerHTML = new DOMParser().parseFromString(FIXTURE, "text/html").body.innerHTML;

  for (const event of Object.values(events)) event.mockClear();

  Object.defineProperty(document, "fullscreenElement", {
    configurable: true,
    value: document.body,
  });
  panel = mountTranscriptPanel(document, events, fakeUiText);
  panel.toggle(element(YOUTUBE_SELECTORS.subtitlesButton));
});

afterEach(() => {
  panel.destroy();
  removePanels();
  Reflect.deleteProperty(document, "fullscreenElement");
  document.body.replaceChildren();
});

describe("transcript panel", () => {
  test("a_sentence_shows_its_minute_and_a_click_goes_to_it", () => {
    panel.render(TRANSLATED, Option.some(transcriptOf(LINES)));

    expect(rows().map((row) => row.textContent)).toEqual([
      "0:00Bonjour à tous.",
      "0:10L’été arrive.",
      "1:02:05It ends here.",
    ]);

    act("li:nth-child(2) button");

    expect(events.onSeek.mock.calls).toEqual([[10_000]]);
  });

  test("a_sentence_not_translated_yet_says_so_in_its_own_language", () => {
    panel.render(TRANSLATED, Option.some(transcriptOf(LINES)));

    const last = shadow().querySelector("li:last-child");

    expect(last?.querySelector("button")?.getAttribute("aria-description")).toBe(
      "<youtube.transcript.pending>",
    );
    expect(last?.querySelector("[data-words]")?.getAttribute("lang")).toBe("en");

    panel.render(
      TRANSLATED,
      Option.some(transcriptOf([...LINES.slice(0, 2), line(3725, "C’est fini.")])),
    );

    expect(last?.querySelector("button")?.hasAttribute("aria-description")).toBe(false);
    expect(last?.querySelector("[data-words]")?.getAttribute("lang")).toBe("fr");
    expect(last?.querySelector("[data-words]")?.textContent).toBe("C’est fini.");
  });

  test("the_search_keeps_the_matching_sentences_and_says_when_there_is_none", () => {
    panel.render(TRANSLATED, Option.some(transcriptOf(LINES)));
    type("ETE");

    expect(shownTexts()).toEqual(["L’été arrive."]);
    expect(shadow().querySelector("mark")?.textContent).toBe("été");

    type("rien");

    expect(shadow().querySelector("[data-empty] p")?.textContent).toBe(
      "<youtube.transcript.notFoundYet>",
    );

    press(shadow().querySelector("input"), "Escape");

    expect(shownTexts()).toHaveLength(3);
    expect(panel.isOpen()).toBe(true);
  });

  test("the_spoken_sentence_is_followed_until_the_reader_scrolls_away", () => {
    panel.render(TRANSLATED, Option.some(transcriptOf(LINES)));

    const list = shadow().querySelector("ol");
    const scrolls = mock(() => {});

    Object.assign(list ?? {}, { scrollTo: scrolls });
    play(11);

    expect(currentText()).toBe("L’été arrive.");
    expect(scrolls).toHaveBeenCalledTimes(1);

    list?.dispatchEvent(new Event("wheel", { bubbles: true }));
    play(3726);

    expect(currentText()).toBe("It ends here.");
    expect(scrolls).toHaveBeenCalledTimes(1);

    act(RESUME);
    play(1);

    expect(scrolls.mock.calls.length).toBeGreaterThan(1);
    expect(shadow().querySelector(RESUME)).toBeNull();
  });

  test("an_ad_never_moves_the_current_sentence", () => {
    panel.render(TRANSLATED, Option.some(transcriptOf(LINES)));
    play(11);
    element(YOUTUBE_SELECTORS.player).classList.add(YOUTUBE_SELECTORS.adShowingClass);
    play(1);

    expect(currentText()).toBe("L’été arrive.");
  });

  test("the_arrows_walk_the_sentences_and_only_the_other_keys_reach_youtube", () => {
    const shortcuts = mock((_event: KeyboardEvent) => {});

    panel.render(TRANSLATED, Option.some(transcriptOf(LINES)));
    document.addEventListener("keydown", shortcuts);
    press(shadow().querySelector("input"), "k");
    press(shadow().querySelector("input"), "ArrowDown");
    press(shadow().activeElement, "ArrowDown");

    expect(shadow().activeElement?.textContent).toContain("L’été");
    expect(shortcuts).not.toHaveBeenCalled();

    press(shadow().activeElement, "k");
    document.removeEventListener("keydown", shortcuts);

    expect(shortcuts).toHaveBeenCalledTimes(1);

    press(shadow().activeElement, "Escape");

    expect(panel.isOpen()).toBe(false);
    expect(document.activeElement).toBe(element(YOUTUBE_SELECTORS.subtitlesButton));
  });

  test("the_whole_video_is_translated_only_on_demand_with_a_way_to_stop", () => {
    panel.render(TRANSLATED, Option.some(transcriptOf(LINES)));

    expect(footer()).toBe("<youtube.transcript.translated 2 3>");
    expect(events.translateAll).not.toHaveBeenCalled();

    act(FOOTER_ACTION);
    panel.render(TRANSLATED, Option.some(transcriptOf(LINES, { finishing: true })));

    expect(events.translateAll).toHaveBeenCalledTimes(1);
    expect(footer()).toBe("<youtube.transcript.finishing 2 3>");

    act(FOOTER_ACTION);

    expect(events.stop).toHaveBeenCalledTimes(1);
  });

  test("a_complete_transcript_downloads_at_once", () => {
    panel.render(TRANSLATED, Option.some(transcriptOf(LINES.slice(0, 2))));
    act("[data-format=vtt]");

    expect(events.download.mock.calls).toEqual([["vtt"]]);
  });

  test("an_incomplete_download_says_what_is_missing_and_offers_to_finish_first", async () => {
    panel.render(TRANSLATED, Option.some(transcriptOf(LINES)));
    act(SRT);
    await settled();

    expect(question()?.textContent).toBe("<youtube.transcript.missing 1>");
    expect(events.download).not.toHaveBeenCalled();

    press(shadow().activeElement, "Escape");
    await settled();

    expect(question()).toBeNull();
    expect(shadow().activeElement?.textContent).toBe("SRT");

    act(SRT);
    await settled();
    act(ANYWAY);
    await settled();

    expect(events.download.mock.calls).toEqual([["srt"]]);

    act(SRT);
    await settled();
    act(FINISH);
    await settled();

    expect(events.translateAll).toHaveBeenCalledTimes(1);
    expect(question()).toBeNull();
  });

  test("a_download_waits_while_translated_sentences_are_still_changing", async () => {
    const changing = transcriptOf(LINES.slice(0, 2), { finishing: true });

    panel.render(TRANSLATED, Option.some(changing));

    expect(footer()).toBe("<youtube.transcript.finishing 2 2>");

    act(SRT);
    await settled();
    const asked = question()?.textContent;
    const finish = shadow().querySelector(FINISH)?.textContent;

    expect(events.download).not.toHaveBeenCalled();
    expect(asked).toBe("<youtube.transcript.changing>");
    expect(finish).toBe("<youtube.transcript.wait>");

    panel.render(TRANSLATED, Option.some(transcriptOf(LINES.slice(0, 2))));
    await settled();

    expect(question()).toBeNull();

    act(SRT);
    await settled();

    expect(events.download.mock.calls).toEqual([["srt"]]);
  });

  test("after_a_failure_the_export_offers_to_translate_the_rest_again", async () => {
    const error = providerError("PROVIDER_UNREACHABLE", "", { baseUrl: "http://server" });

    panel.render({ kind: "error", error }, Option.some(transcriptOf(LINES, { finishing: true })));
    act(SRT);
    await settled();
    const label = shadow().querySelector(FINISH)?.textContent;
    act(FINISH);
    await settled();

    expect(label).toBe("<youtube.transcript.finishFirst>");
    expect(events.translateAll).toHaveBeenCalledTimes(1);
  });

  test("without_sentences_it_says_what_to_do", () => {
    const message = (): string | null | undefined =>
      shadow().querySelector("[data-empty] p")?.textContent;

    panel.render({ kind: "original" }, Option.none());

    expect(message()).toBe("<youtube.transcript.off>");

    act("[data-empty] button");
    panel.render({ kind: "translating" }, Option.none());

    expect(message()).toBe("<youtube.transcript.loading>");

    panel.render(
      {
        kind: "error",
        error: providerError("PROVIDER_UNREACHABLE", "", { baseUrl: "http://server" }),
      },
      Option.none(),
    );

    expect(events.start).toHaveBeenCalledTimes(1);
    expect(message()).toBe("No model server at http://server.");

    act("[data-empty] button");

    expect(events.retry).toHaveBeenCalledTimes(1);
  });
});
