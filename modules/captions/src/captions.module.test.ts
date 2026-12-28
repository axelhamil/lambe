import { describe, expect, mock, test } from "bun:test";
import { EventBus } from "@lambe/kernel/event-bus";
import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type { BatchTranslateOptions } from "@lambe/translation/application/ports/batch-translator";
import type { BatchRequest } from "@lambe/translation/domain/contract/batch-request";
import type { VideoBrief } from "@lambe/translation/domain/contract/content-brief";
import {
  type ProviderError,
  providerError,
  requestCancelled,
} from "@lambe/translation/domain/contract/provider-error";
import type { SegmentOutcome } from "@lambe/translation/domain/contract/segment";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { CaptionSurfaceListener } from "./application/ports/caption-surface";
import { InMemoryCaptionSurface } from "./application/testing/in-memory-caption-surface";
import { type CaptionsDeps, createCaptions } from "./captions.module";
import type { CaptionFileFormat } from "./domain/export/caption-file";
import {
  type CaptionLoadFailure,
  captionLoadError,
  liveVideo,
  noCaptions,
} from "./domain/playback/caption-error";
import type { CaptionLine } from "./domain/playback/caption-timeline";
import type { CaptionTrack, TimedText } from "./domain/sentence/caption-track";
import type { SentenceJump } from "./domain/sentence/sentence-jump";
import { VideoId } from "./domain/sentence/value-objects/video-id.vo";

const language = (code: string): LanguageCode => LanguageCode.create(code).getValue();

const videoId = (value: string): VideoId => VideoId.create(value).getValue();

const target = language("fr");

const VIDEO = videoId("dQw4w9WgXcQ");

const OTHER = videoId("9bZkp7q19f0");

const BRIEF: VideoBrief = {
  kind: "captions",
  host: "www.youtube.com",
  url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  title: "Never Gonna Give You Up",
  channel: "Rick Astley",
  description: "The official video for Never Gonna Give You Up.",
};

const SPOKEN = {
  kind: "captions",
  videoId: VIDEO.value,
  host: BRIEF.host,
  generated: true,
  topics: [],
};

const cue = (index: number, word: string): TimedText => ({
  text: `${word} ${index}.`,
  startMs: index * 5000,
  endMs: index * 5000 + 4000,
});

const manualTrack = (
  count: number,
  options: { video?: VideoId; language?: string; word?: string } = {},
): CaptionTrack => ({
  videoId: options.video ?? VIDEO,
  language: language(options.language ?? "en"),
  generated: false,
  units: Array.from({ length: count }, (_, index) => cue(index, options.word ?? "Sentence")),
});

const spokenTrack = (count: number): CaptionTrack => ({
  videoId: VIDEO,
  language: language("en"),
  generated: true,
  units: Array.from({ length: count }, (_, sentence) =>
    ["Sentence", "number", `${sentence}`, "is", "here."].map((text, word) => ({
      text,
      startMs: sentence * 5000 + word * 500,
      endMs: sentence * 5000 + word * 500 + 450,
    })),
  ).flat(),
});

type Translate = (
  request: BatchRequest,
  options?: BatchTranslateOptions,
) => Promise<Result<SegmentOutcome[], ProviderError>>;

const frenchOutcomes = (request: BatchRequest): Result<SegmentOutcome[], ProviderError> =>
  Result.ok(
    request.segments.map(
      (segment): SegmentOutcome => ({
        id: segment.id,
        status: "translated",
        markup: `fr ${segment.markup}`,
        fromCache: false,
      }),
    ),
  );

const french: Translate = async (request) => frenchOutcomes(request);

const streamed = (id: string, text: string): SegmentOutcome => ({
  id,
  status: "translated",
  markup: `fr ${text}`,
  fromCache: false,
});

const forbidden = providerError("PROVIDER_FORBIDDEN_ORIGIN", "Ollama refused the origin.");

const broken = providerError("PROVIDER_BAD_RESPONSE", "Ollama answered with HTTP 500.");

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function captionActions(deps: Omit<CaptionsDeps, "videos" | "warmUp" | "events">) {
  const captions = createCaptions({
    ...deps,
    videos: { current: () => Option.none() },
    warmUp: () => undefined,
    events: new EventBus(),
  });
  const { view } = captions;

  captions.watchPlayer();

  return {
    state: () => view.state(),
    transcript: () => view.transcript(),
    watchTranscript: (watcher: () => void) => view.watchTranscript(watcher),
    whenIdle: () => view.whenIdle(),
    toggle: async () => captions.toggleCaptions.execute(),
    stop: () => captions.closeCaptions.execute(),
    retry: () => captions.retryCaptions.execute(),
    translateWhole: () => captions.translateWholeVideo.execute(),
    stopWhole: () => captions.stopWholeVideo.execute(),
    jump: (jump: SentenceJump) => captions.jumpToSentence.execute(jump),
    captionFile: (format: CaptionFileFormat) => captions.exportCaptions.execute(format),
    retarget: ({ value }: LanguageCode) => captions.changeTargetLanguage.execute({ target: value }),
  };
}

interface ControlledCall {
  request: BatchRequest;
  options: BatchTranslateOptions;
  finish: (result: Result<SegmentOutcome[], ProviderError>) => void;
}

function controlledTranslator() {
  const calls: ControlledCall[] = [];
  const arrivals: Array<() => void> = [];
  const mode = { auto: false };

  const translate: Translate = (request, options = {}) =>
    new Promise((finish) => {
      calls.push({ request, options, finish });
      arrivals.shift()?.();

      if (mode.auto) finish(frenchOutcomes(request));
    });

  const nextCall = (): Promise<void> =>
    new Promise((resolve) => {
      arrivals.push(resolve);
    });

  const call = (index: number): ControlledCall => {
    const found = calls[index];

    if (found === undefined) throw new Error(`No call at ${index}.`);

    return found;
  };

  const autoFinish = (): void => {
    mode.auto = true;
  };

  return { translate, calls, call, nextCall, autoFinish };
}

function setup(
  options: {
    translate?: Translate;
    playhead?: number;
    sentencesPerRequest?: number;
    aheadMs?: number;
    captionWaitMs?: number;
    captionRetryMs?: number;
  } = {},
) {
  const surface = new InMemoryCaptionSurface(
    Option.some(VIDEO),
    Option.some(options.playhead ?? 0),
    BRIEF,
  );
  const shown: { lines: CaptionLine[] } = { lines: [] };
  const display = {
    update: mock((lines: CaptionLine[]) => {
      shown.lines = lines;
    }),
    clear: mock(() => {
      shown.lines = [];
    }),
  };
  const translator = { translate: mock(options.translate ?? french) };
  const service = captionActions({
    surface,
    display,
    translator,
    capacity: { concurrency: () => Option.some(1) },
    target,
    maxConcurrency: 1,
    sentencesPerRequest: options.sentencesPerRequest ?? 3,
    aheadMs: options.aheadMs ?? 600_000,
    captionWaitMs: options.captionWaitMs,
    captionRetryMs: options.captionRetryMs,
    pause: async () => undefined,
  });

  const emit = (event: (listener: CaptionSurfaceListener) => void): void => {
    for (const listener of surface.listeners) event(listener);
  };

  const load = (track: CaptionTrack): void => emit((listener) => listener.onTrack(track));

  const seek = (ms: number): void => {
    surface.playhead = Option.some(ms);
    emit((listener) => listener.onPlayhead(Option.some(ms), true));
  };

  const play = (ms: number): void => {
    surface.playhead = Option.some(ms);
    emit((listener) => listener.onPlayhead(Option.some(ms), false));
  };

  const navigate = (video: VideoId): void => {
    surface.video = Option.some(video);
    emit((listener) => listener.onNavigate(Option.some(video)));
  };

  const captionsOff = (): void => emit((listener) => listener.onCaptionsOff());

  const failTrack = (failure: CaptionLoadFailure): void =>
    emit((listener) => listener.onTrackFailure(failure));

  const ad = (showing: boolean): void => {
    surface.adPlaying = showing;
    emit((listener) => listener.onAd(showing));
  };

  const requests = (): BatchRequest[] =>
    translator.translate.mock.calls.map(([request]) => request);

  const sent = (): string[][] =>
    requests().map((request) => request.segments.map((segment) => segment.markup));

  const texts = (): string[] => shown.lines.map((line) => line.text);

  const flags = (): boolean[] => shown.lines.map((line) => line.translated);

  return {
    surface,
    translator,
    service,
    load,
    seek,
    play,
    navigate,
    captionsOff,
    failTrack,
    ad,
    requests,
    sent,
    texts,
    flags,
  };
}

const statusesOf = (service: ReturnType<typeof captionActions>): string[] =>
  service
    .transcript()
    .map(({ lines }) => lines.map(({ status }) => status))
    .unwrapOr([]);

const segmentsOf = (call: ControlledCall): string[] =>
  call.request.segments.map((segment) => segment.markup);

describe("captions", () => {
  test("first_request_holds_only_the_sentence_at_the_playhead", async () => {
    const controlled = controlledTranslator();
    const { service, load } = setup({ translate: controlled.translate, playhead: 12000 });
    load(manualTrack(8));

    const first = controlled.nextCall();
    await service.toggle();
    await first;
    await flush();
    const heldAlone = controlled.calls.length;
    const second = controlled.nextCall();
    controlled.call(0).finish(frenchOutcomes(controlled.call(0).request));
    await second;

    expect(heldAlone).toBe(1);
    expect(segmentsOf(controlled.call(0))).toEqual(["Sentence 2."]);
    expect(segmentsOf(controlled.call(1))).toEqual(["Sentence 3.", "Sentence 4.", "Sentence 5."]);
  });

  test("following_requests_cover_the_window_ahead_then_the_rest_in_order", async () => {
    const { service, load, sent } = setup({ playhead: 12000, sentencesPerRequest: 2 });
    load(manualTrack(8));

    await service.toggle();
    service.translateWhole();
    await service.whenIdle();

    expect(sent()).toEqual([
      ["Sentence 2."],
      ["Sentence 3.", "Sentence 4."],
      ["Sentence 5.", "Sentence 6."],
      ["Sentence 7.", "Sentence 0."],
      ["Sentence 1."],
    ]);
  });

  test("only_the_window_ahead_is_translated_until_the_whole_video_is_asked_for", async () => {
    const { service, load, sent, play } = setup({ aheadMs: 12000, sentencesPerRequest: 2 });
    load(manualTrack(12));

    await service.toggle();
    await service.whenIdle();
    const opened = { sent: sent().flat(), state: service.state() };
    play(10000);
    await service.whenIdle();
    const later = sent().flat().slice(opened.sent.length);
    service.translateWhole();
    await service.whenIdle();

    expect(opened.sent).toEqual(["Sentence 0.", "Sentence 1.", "Sentence 2."]);
    expect(opened.state).toEqual({ kind: "translated" });
    expect(later).toEqual(["Sentence 3.", "Sentence 4."]);
    expect(sent().flat()).toHaveLength(12);
    expect(statusesOf(service)).toEqual(Array.from({ length: 12 }, () => "translated"));
  });

  test("the_whole_video_never_goes_before_the_sentences_about_to_be_heard", async () => {
    const controlled = controlledTranslator();
    const { service, load, seek } = setup({
      translate: controlled.translate,
      aheadMs: 6000,
      sentencesPerRequest: 1,
    });
    load(manualTrack(30));
    await service.toggle();
    service.translateWhole();
    await flush();
    controlled.call(0).finish(frenchOutcomes(controlled.call(0).request));
    await flush();
    controlled.call(1).finish(frenchOutcomes(controlled.call(1).request));
    await flush();
    seek(100_000);
    await flush();

    expect(controlled.calls.slice(0, 4).flatMap(segmentsOf)).toEqual([
      "Sentence 0.",
      "Sentence 1.",
      "Sentence 2.",
      "Sentence 3.",
    ]);
    expect(controlled.call(2).options.signal?.aborted).toBe(true);
    expect(controlled.call(3).options.signal?.aborted).toBe(true);
    controlled.call(2).finish(Result.fail(requestCancelled()));
    controlled.call(3).finish(Result.fail(requestCancelled()));
    await flush();
    expect(segmentsOf(controlled.call(4))).toEqual(["Sentence 20."]);
    service.stop();
  });

  test("stopping_the_whole_video_keeps_what_is_done_and_the_window_ahead", async () => {
    const controlled = controlledTranslator();
    const { service, load, texts } = setup({
      translate: controlled.translate,
      aheadMs: 6000,
      sentencesPerRequest: 1,
    });
    load(manualTrack(8));
    await service.toggle();
    service.translateWhole();
    await flush();
    controlled.call(0).finish(frenchOutcomes(controlled.call(0).request));
    await flush();
    const running = service.transcript().unwrap().finishing;
    service.stopWhole();
    const aborted = [1, 2].map((index) => controlled.call(index).options.signal?.aborted);
    controlled.call(1).finish(frenchOutcomes(controlled.call(1).request));
    controlled.call(2).finish(Result.fail(requestCancelled()));
    await service.whenIdle();

    expect(running).toBe(true);
    expect(aborted).toEqual([false, true]);
    expect(controlled.calls).toHaveLength(3);
    expect(texts().slice(0, 3)).toEqual(["fr Sentence 0.", "fr Sentence 1.", "Sentence 2."]);
    expect(service.transcript().unwrap().finishing).toBe(false);
    expect(service.state()).toEqual({ kind: "translated" });
  });

  test("stopping_the_whole_video_keeps_the_sentences_already_shown_translated", async () => {
    const controlled = controlledTranslator();
    const { service, load, texts } = setup({
      translate: controlled.translate,
      aheadMs: 6000,
      sentencesPerRequest: 3,
    });
    load(manualTrack(8));
    await service.toggle();
    service.translateWhole();
    await flush();
    controlled.call(0).finish(frenchOutcomes(controlled.call(0).request));
    await flush();
    const far = controlled.call(2);
    far.options.onOutcome?.(streamed("4", "Sentence 4."));
    far.options.onOutcome?.({ id: "5", status: "failed", code: "TRANSLATION_EMPTY" });
    const shown = texts()[4];
    service.stopWhole();
    far.finish(Result.fail(requestCancelled()));
    controlled.call(1).finish(frenchOutcomes(controlled.call(1).request));
    await service.whenIdle();
    const statuses = statusesOf(service);

    expect(far.request.segments.map(({ id }) => id)).toContain("4");
    expect(far.options.signal?.aborted).toBe(true);
    expect([shown, texts()[4]]).toEqual(["fr Sentence 4.", "fr Sentence 4."]);
    expect([statuses[4], statuses[5]]).toEqual(["translated", "pending"]);
  });

  test("the_file_carries_what_the_captions_show", async () => {
    const { service, load } = setup({ aheadMs: 6000, sentencesPerRequest: 1 });
    load(manualTrack(3));

    expect(service.captionFile("srt").isNone()).toBe(true);

    await service.toggle();
    await service.whenIdle();
    const { content } = service.captionFile("srt").unwrap();

    expect(content.split("\n").filter((row) => row.includes("Sentence"))).toEqual([
      "fr Sentence 0.",
      "fr Sentence 1.",
      "Sentence 2.",
    ]);
  });

  test("asking_for_the_whole_video_after_a_failure_starts_again", async () => {
    let down = true;
    const { service, load } = setup({
      translate: async (request) =>
        down ? Result.fail(providerError("PROVIDER_UNREACHABLE", "")) : frenchOutcomes(request),
    });
    load(manualTrack(4));
    await service.toggle();
    await service.whenIdle();
    const failed = service.state().kind;
    down = false;
    service.translateWhole();
    await service.whenIdle();

    expect(failed).toBe("error");
    expect(statusesOf(service)).toEqual(Array.from({ length: 4 }, () => "translated"));
  });

  test("asking_for_the_whole_video_again_retries_what_was_left_in_the_original", async () => {
    let refused = true;
    const { service, load } = setup({
      translate: async (request) =>
        Result.ok(
          frenchOutcomes(request)
            .getValue()
            .map(
              (outcome): SegmentOutcome =>
                refused && outcome.id === "1"
                  ? { id: "1", status: "failed", code: "PLACEHOLDER_LOST" }
                  : outcome,
            ),
        ),
    });
    load({
      ...manualTrack(3),
      units: [...manualTrack(3).units, { text: "[Applause]", startMs: 15000, endMs: 16000 }],
    });
    await service.toggle();
    service.translateWhole();
    await service.whenIdle();
    const first = statusesOf(service);
    refused = false;
    service.translateWhole();
    await service.whenIdle();

    expect(first).toEqual(["translated", "missed", "translated", "kept"]);
    expect(statusesOf(service)).toEqual(["translated", "translated", "translated", "kept"]);
  });

  test("the_transcript_leaves_with_the_video_and_its_watcher_is_told", async () => {
    const { service, load, navigate } = setup();
    const seen: (string | undefined)[] = [];
    const unwatch = service.watchTranscript(() =>
      seen.push(
        service
          .transcript()
          .map(({ videoId }) => videoId.value)
          .toUndefined(),
      ),
    );
    load(manualTrack(2));
    await service.toggle();
    await service.whenIdle();
    navigate(OTHER);
    const left = seen.at(-1);
    load(manualTrack(2, { video: OTHER }));
    await service.whenIdle();
    unwatch();
    const count = seen.length;
    service.stop();

    expect(seen).toContain(VIDEO.value);
    expect(left).toBeUndefined();
    expect(seen.at(-1)).toBe(OTHER.value);
    expect(seen).toHaveLength(count);
    expect(service.transcript().isNone()).toBe(true);
  });

  test("translations_reach_the_display_as_they_stream", async () => {
    const controlled = controlledTranslator();
    const { service, load, texts } = setup({ translate: controlled.translate });
    load(manualTrack(3));

    const first = controlled.nextCall();
    await service.toggle();
    await first;
    const second = controlled.nextCall();
    controlled.call(0).finish(frenchOutcomes(controlled.call(0).request));
    await second;
    controlled.call(1).options.onOutcome?.(streamed("1", "Sentence 1."));
    const midStream = texts();
    const midState = service.state();
    controlled.call(1).finish(frenchOutcomes(controlled.call(1).request));
    await service.whenIdle();

    expect(midStream).toEqual(["fr Sentence 0.", "fr Sentence 1.", "Sentence 2."]);
    expect(midState).toEqual({ kind: "translating" });
    expect(texts()).toEqual(["fr Sentence 0.", "fr Sentence 1.", "fr Sentence 2."]);
    expect(service.state()).toEqual({ kind: "translated" });
  });

  test("streamed_translations_give_way_to_the_final_outcome", async () => {
    const controlled = controlledTranslator();
    const { service, load, texts } = setup({ translate: controlled.translate });
    load(manualTrack(3));

    const first = controlled.nextCall();
    await service.toggle();
    await first;
    const second = controlled.nextCall();
    controlled.call(0).finish(frenchOutcomes(controlled.call(0).request));
    await second;
    controlled.call(1).options.onOutcome?.(streamed("1", "shifted"));
    controlled.call(1).options.onOutcome?.(streamed("2", "shifted"));
    controlled.call(1).options.onOutcome?.(streamed("1", "Sentence 1."));
    const corrected = texts();
    controlled
      .call(1)
      .finish(
        Result.ok([
          streamed("1", "Sentence 1."),
          { id: "2", status: "failed", code: "RESPONSE_MISSING_SEGMENT" },
        ]),
      );
    await service.whenIdle();

    expect(corrected).toEqual(["fr Sentence 0.", "fr Sentence 1.", "fr shifted"]);
    expect(texts()).toEqual(["fr Sentence 0.", "fr Sentence 1.", "Sentence 2."]);
  });

  test("a_streamed_line_never_shows_its_original_again_while_it_settles", async () => {
    const controlled = controlledTranslator();
    const { service, load, texts } = setup({ translate: controlled.translate });
    load(manualTrack(3));

    const first = controlled.nextCall();
    await service.toggle();
    await first;
    const second = controlled.nextCall();
    controlled.call(0).finish(frenchOutcomes(controlled.call(0).request));
    await second;
    controlled.call(1).options.onOutcome?.(streamed("1", "Sentence 1."));
    const shown: (string | undefined)[] = [];
    service.watchTranscript(() => shown.push(texts()[1]));
    controlled.call(1).finish(frenchOutcomes(controlled.call(1).request));
    await service.whenIdle();

    expect(new Set(shown)).toEqual(new Set(["fr Sentence 1."]));
  });

  test("streamed_translation_of_a_request_that_fails_is_taken_back", async () => {
    const controlled = controlledTranslator();
    const { service, load, texts } = setup({ translate: controlled.translate });
    load(manualTrack(3));

    const first = controlled.nextCall();
    await service.toggle();
    await first;
    const second = controlled.nextCall();
    controlled.call(0).finish(frenchOutcomes(controlled.call(0).request));
    await second;
    controlled.call(1).options.onOutcome?.(streamed("1", "shifted"));
    controlled.call(1).finish(Result.fail(forbidden));
    await service.whenIdle();

    expect(texts()).toEqual(["fr Sentence 0.", "Sentence 1.", "Sentence 2."]);
  });

  test("pending_and_failed_sentences_show_their_original", async () => {
    const controlled = controlledTranslator();
    const { service, load, texts, flags } = setup({ translate: controlled.translate });
    load(manualTrack(3));

    const first = controlled.nextCall();
    await service.toggle();
    await first;
    const pending = { texts: texts(), flags: flags() };
    const second = controlled.nextCall();
    controlled.call(0).finish(frenchOutcomes(controlled.call(0).request));
    await second;
    controlled
      .call(1)
      .finish(
        Result.ok([
          streamed("1", "Sentence 1."),
          { id: "2", status: "failed", code: "PLACEHOLDER_LOST" },
        ]),
      );
    await service.whenIdle();

    expect(pending).toEqual({
      texts: ["Sentence 0.", "Sentence 1.", "Sentence 2."],
      flags: [false, false, false],
    });
    expect(texts()).toEqual(["fr Sentence 0.", "fr Sentence 1.", "Sentence 2."]);
    expect(flags()).toEqual([true, true, false]);
    expect(service.state()).toEqual({ kind: "translated", untranslated: 1 });
  });

  test("jumps_move_the_video_only_while_the_translation_is_on", async () => {
    const { surface, service, load } = setup({ playhead: 7000 });

    service.jump("next");
    await service.toggle();
    service.jump("next");
    load(manualTrack(4));
    service.jump("next");
    service.jump("previous");
    await service.toggle();
    service.jump("replay");

    expect(surface.seeks).toEqual([10000, 5000]);
  });

  test("seek_forward_aborts_far_requests_and_starts_at_the_new_playhead", async () => {
    const controlled = controlledTranslator();
    const { service, load, seek, flags } = setup({
      translate: controlled.translate,
      sentencesPerRequest: 2,
    });
    load(manualTrack(20));

    const first = controlled.nextCall();
    await service.toggle();
    await first;
    const lanes = Promise.all([controlled.nextCall(), controlled.nextCall()]);
    controlled.call(0).finish(frenchOutcomes(controlled.call(0).request));
    await lanes;
    seek(60000);
    const aborted = [1, 2].map((index) => controlled.call(index).options.signal?.aborted);
    controlled.autoFinish();
    controlled.call(1).finish(Result.fail(requestCancelled()));
    controlled.call(2).finish(Result.fail(requestCancelled()));
    await service.whenIdle();

    expect(segmentsOf(controlled.call(1))).toEqual(["Sentence 1.", "Sentence 2."]);
    expect(segmentsOf(controlled.call(2))).toEqual(["Sentence 3.", "Sentence 4."]);
    expect(aborted).toEqual([true, true]);
    expect(segmentsOf(controlled.call(3))).toEqual(["Sentence 12."]);
    expect(segmentsOf(controlled.call(4))).toEqual(["Sentence 13.", "Sentence 14."]);
    expect(flags().slice(12)).toEqual(Array.from({ length: 8 }, () => true));
    expect(service.state()).toEqual({ kind: "translated" });
  });

  test("a_request_aborted_by_a_seek_shows_nothing_more", async () => {
    const controlled = controlledTranslator();
    const { service, load, seek, texts } = setup({
      translate: controlled.translate,
      sentencesPerRequest: 2,
      aheadMs: 20_000,
    });
    load(manualTrack(20));

    const first = controlled.nextCall();
    await service.toggle();
    await first;
    const second = controlled.nextCall();
    controlled.call(0).finish(frenchOutcomes(controlled.call(0).request));
    await second;
    seek(60000);
    controlled.call(1).options.onOutcome?.(streamed("1", "Sentence 1."));

    expect(controlled.call(1).options.signal?.aborted).toBe(true);
    expect(texts()[1]).toBe("Sentence 1.");
  });

  test("aborted_requests_finishing_after_a_seek_leave_the_lead_alone", async () => {
    const controlled = controlledTranslator();
    const { service, load, seek } = setup({
      translate: controlled.translate,
      sentencesPerRequest: 2,
    });
    load(manualTrack(20));

    const first = controlled.nextCall();
    await service.toggle();
    await first;
    const lanes = Promise.all([controlled.nextCall(), controlled.nextCall()]);
    controlled.call(0).finish(frenchOutcomes(controlled.call(0).request));
    await lanes;
    seek(60000);
    const lead = controlled.nextCall();
    controlled.call(1).finish(Result.fail(requestCancelled()));
    await lead;
    controlled.call(2).finish(Result.fail(requestCancelled()));
    await flush();
    const whileLeading = controlled.calls.length;
    controlled.autoFinish();
    controlled.call(3).finish(frenchOutcomes(controlled.call(3).request));
    await service.whenIdle();

    expect(segmentsOf(controlled.call(3))).toEqual(["Sentence 12."]);
    expect(whileLeading).toBe(4);
    expect(segmentsOf(controlled.call(4))).toEqual(["Sentence 13.", "Sentence 14."]);
  });

  test("restarted_session_requests_never_alias_the_previous_session", async () => {
    const controlled = controlledTranslator();
    const { service, load, seek, texts, flags } = setup({
      translate: controlled.translate,
      sentencesPerRequest: 2,
    });
    load(manualTrack(20));

    const first = controlled.nextCall();
    await service.toggle();
    await first;
    const lanes = Promise.all([controlled.nextCall(), controlled.nextCall()]);
    controlled.call(0).finish(frenchOutcomes(controlled.call(0).request));
    await lanes;
    await service.toggle();
    await service.toggle();
    const restartedFirst = controlled.nextCall();
    controlled.call(2).finish(Result.fail(requestCancelled()));
    await restartedFirst;
    const restartedSecond = controlled.nextCall();
    controlled.call(1).options.onOutcome?.(streamed("1", "Sentence 1."));
    controlled.call(1).finish(frenchOutcomes(controlled.call(1).request));
    await restartedSecond;
    const afterLateOutcomes = texts().slice(0, 3);
    seek(60000);
    const aborted = [3, 4].map((index) => controlled.call(index).options.signal?.aborted);
    controlled.autoFinish();
    controlled.call(3).finish(Result.fail(requestCancelled()));
    controlled.call(4).finish(Result.fail(requestCancelled()));
    await service.whenIdle();

    expect(segmentsOf(controlled.call(3))).toEqual(["Sentence 1.", "Sentence 2."]);
    expect(segmentsOf(controlled.call(4))).toEqual(["Sentence 3.", "Sentence 4."]);
    expect(afterLateOutcomes).toEqual(["fr Sentence 0.", "Sentence 1.", "Sentence 2."]);
    expect(aborted).toEqual([true, true]);
    expect(segmentsOf(controlled.call(5))).toEqual(["Sentence 12."]);
    expect(flags().slice(12)).toEqual(Array.from({ length: 8 }, () => true));
  });

  test("navigation_aborts_in_flight_and_drops_late_outcomes", async () => {
    const controlled = controlledTranslator();
    const { service, load, navigate, texts } = setup({ translate: controlled.translate });
    load(manualTrack(3));

    const first = controlled.nextCall();
    await service.toggle();
    await first;
    navigate(OTHER);
    const aborted = controlled.call(0).options.signal?.aborted;
    controlled.call(0).options.onOutcome?.(streamed("0", "Sentence 0."));
    controlled.call(0).finish(Result.ok([streamed("0", "Sentence 0.")]));
    await flush();
    const afterLateOutcomes = texts();
    controlled.autoFinish();
    load(manualTrack(2, { video: OTHER, word: "Line" }));
    await service.whenIdle();

    expect(aborted).toBe(true);
    expect(afterLateOutcomes).toEqual([]);
    expect(texts()).toEqual(["fr Line 0.", "fr Line 1."]);
    expect(service.state()).toEqual({ kind: "translated" });
  });

  test("navigation_with_requests_in_flight_starts_the_new_video_with_one_sentence", async () => {
    const controlled = controlledTranslator();
    const { service, load, navigate } = setup({
      translate: controlled.translate,
      sentencesPerRequest: 2,
    });
    load(manualTrack(20));

    const first = controlled.nextCall();
    await service.toggle();
    await first;
    const lanes = Promise.all([controlled.nextCall(), controlled.nextCall()]);
    controlled.call(0).finish(frenchOutcomes(controlled.call(0).request));
    await lanes;
    navigate(OTHER);
    load(manualTrack(6, { video: OTHER, word: "Line" }));
    const lead = controlled.nextCall();
    controlled.call(1).finish(Result.fail(requestCancelled()));
    await lead;
    controlled.call(2).finish(Result.fail(requestCancelled()));
    await flush();

    expect(segmentsOf(controlled.call(3))).toEqual(["Line 0."]);
    expect(controlled.calls.length).toBe(4);
  });

  test("provider_failure_before_navigation_does_not_block_the_next_video", async () => {
    const controlled = controlledTranslator();
    const { service, load, navigate, texts } = setup({
      translate: controlled.translate,
      sentencesPerRequest: 2,
    });
    load(manualTrack(20));

    const first = controlled.nextCall();
    await service.toggle();
    await first;
    const lanes = Promise.all([controlled.nextCall(), controlled.nextCall()]);
    controlled.call(0).finish(frenchOutcomes(controlled.call(0).request));
    await lanes;
    controlled.call(1).finish(Result.fail(forbidden));
    await flush();
    navigate(OTHER);
    controlled.autoFinish();
    load(manualTrack(2, { video: OTHER, word: "Line" }));
    controlled.call(2).finish(Result.fail(requestCancelled()));
    await service.whenIdle();

    expect(texts()).toEqual(["fr Line 0.", "fr Line 1."]);
    expect(service.state()).toEqual({ kind: "translated" });
  });

  test("activation_is_sticky_across_navigation", async () => {
    const { service, surface, load, navigate, texts } = setup();
    load(manualTrack(2));
    await service.toggle();
    await service.whenIdle();

    navigate(OTHER);
    const waiting = service.state();
    load(manualTrack(2, { video: OTHER, word: "Line" }));
    await service.whenIdle();

    expect(waiting).toEqual({ kind: "translating" });
    expect(texts()).toEqual(["fr Line 0.", "fr Line 1."]);
    expect(service.state()).toEqual({ kind: "translated" });
    expect(surface.nativeHidden).toBe(true);
  });

  test("leaving_the_videos_gives_the_captions_back_and_the_next_video_resumes", async () => {
    const { service, surface, load, navigate, texts } = setup();
    load(manualTrack(2));
    await service.toggle();
    await service.whenIdle();
    const loads = surface.loads;

    surface.video = Option.none();
    for (const listener of surface.listeners) listener.onNavigate(Option.none());

    expect(surface.nativeHidden).toBe(false);
    expect(surface.loads).toBe(loads);

    navigate(OTHER);
    load(manualTrack(2, { video: OTHER }));
    await service.whenIdle();

    expect(texts()).toEqual(["fr Sentence 0.", "fr Sentence 1."]);
    expect(surface.nativeHidden).toBe(true);
  });

  test("identical_track_is_ignored", async () => {
    const controlled = controlledTranslator();
    const { service, load, texts } = setup({ translate: controlled.translate });
    load(manualTrack(3));
    const first = controlled.nextCall();
    await service.toggle();
    await first;

    load(manualTrack(3));
    await flush();

    expect(controlled.call(0).options.signal?.aborted).toBe(false);
    expect(controlled.calls.length).toBe(1);
    expect(texts()).toEqual(["Sentence 0.", "Sentence 1.", "Sentence 2."]);
  });

  test("new_language_restarts_the_session", async () => {
    const controlled = controlledTranslator();
    const { service, load, texts } = setup({ translate: controlled.translate });
    load(manualTrack(3));
    const first = controlled.nextCall();
    await service.toggle();
    await first;

    const restarted = controlled.nextCall();
    load(manualTrack(3, { language: "de", word: "Satz" }));
    await restarted;

    expect(controlled.call(0).options.signal?.aborted).toBe(true);
    expect(controlled.call(1).request.source.unwrap().value).toBe("de");
    expect(segmentsOf(controlled.call(1))).toEqual(["Satz 0."]);
    expect(texts()).toEqual(["Satz 0.", "Satz 1.", "Satz 2."]);
  });

  test("target_language_track_costs_zero_calls", async () => {
    const { service, translator, load, texts } = setup();
    load(manualTrack(2, { language: "fr-FR", word: "Phrase" }));

    await service.toggle();
    await service.whenIdle();

    expect(translator.translate).not.toHaveBeenCalled();
    expect(texts()).toEqual(["Phrase 0.", "Phrase 1."]);
    expect(service.state()).toEqual({ kind: "translated" });
  });

  test("sound_pieces_show_their_original_and_are_never_sent", async () => {
    const controlled = controlledTranslator();
    const { service, load, texts, flags } = setup({ translate: controlled.translate });
    const spoken = spokenTrack(2);
    load({
      ...spoken,
      units: [
        { text: "[Music]", startMs: 0, endMs: 900 },
        ...spoken.units.map((unit) => ({
          ...unit,
          startMs: unit.startMs + 1000,
          endMs: unit.endMs + 1000,
        })),
      ],
    });

    const first = controlled.nextCall();
    await service.toggle();
    await first;
    const lead = segmentsOf(controlled.call(0));
    controlled.autoFinish();
    controlled.call(0).finish(frenchOutcomes(controlled.call(0).request));
    await service.whenIdle();

    expect(lead).toEqual(["Sentence number 0 is here."]);
    expect(controlled.calls.flatMap(segmentsOf)).not.toContain("[Music]");
    expect(texts()[0]).toBe("[Music]");
    expect(flags()).toEqual([false, true, true]);
    expect(service.state()).toEqual({ kind: "translated" });
  });

  test("bracketed_cue_of_a_manual_track_is_never_sent", async () => {
    const { service, load, sent, texts } = setup();
    const track = manualTrack(2);
    load({
      ...track,
      units: [...track.units, { text: "[Applause]", startMs: 10000, endMs: 12000 }],
    });

    await service.toggle();
    await service.whenIdle();

    expect(sent().flat()).not.toContain("[Applause]");
    expect(texts()).toEqual(["fr Sentence 0.", "fr Sentence 1.", "[Applause]"]);
  });

  test("sentence_over_several_cues_is_sent_once_and_shown_as_whole_captions", async () => {
    const controlled = controlledTranslator();
    const { service, load, texts, flags } = setup({ translate: controlled.translate });
    const track: CaptionTrack = {
      ...manualTrack(0),
      units: [
        { text: "There are three themes", startMs: 0, endMs: 2000 },
        { text: "running through the talk.", startMs: 2000, endMs: 4000 },
        { text: "They matter a lot. They last.", startMs: 4000, endMs: 7000 },
      ],
    };
    load(track);

    const first = controlled.nextCall();
    await service.toggle();
    await first;
    const pending = texts();
    controlled.autoFinish();
    controlled.call(0).finish(frenchOutcomes(controlled.call(0).request));
    await service.whenIdle();
    const translated = texts();
    const calls = controlled.calls.length;
    await service.toggle();
    await service.toggle();
    await service.whenIdle();

    expect(segmentsOf(controlled.call(0))).toEqual([
      "There are three themes running through the talk.",
    ]);
    expect(pending).toEqual([
      "There are three themes\nrunning through the talk.",
      "They matter a lot. They last.",
    ]);
    expect(translated).toEqual([
      "fr There are three themes\nrunning through the talk.",
      "fr They matter a lot. They last.",
    ]);
    expect(flags()).toEqual([true, true]);
    expect(texts()).toEqual(translated);
    expect(controlled.calls.length).toBe(calls);
  });

  test("toggle_off_restores_native_captions_and_cc_state", async () => {
    const controlled = controlledTranslator();
    const { service, surface, load, texts } = setup({ translate: controlled.translate });
    load(manualTrack(3));
    const first = controlled.nextCall();
    await service.toggle();
    await first;

    await service.toggle();

    expect(controlled.call(0).options.signal?.aborted).toBe(true);
    expect(texts()).toEqual([]);
    expect(surface.nativeHidden).toBe(false);
    expect(surface.loads).toBe(1);
    expect(surface.restores).toBe(1);
    expect(service.state()).toEqual({ kind: "original" });
  });

  test("toggle_on_again_is_instant_and_sends_nothing", async () => {
    const { service, translator, load, texts } = setup();
    load(manualTrack(4));
    await service.toggle();
    await service.whenIdle();
    const callsBefore = translator.translate.mock.calls.length;
    await service.toggle();

    await service.toggle();
    const instant = { state: service.state(), texts: texts() };
    await service.whenIdle();

    expect(instant).toEqual({
      state: { kind: "translated" },
      texts: ["fr Sentence 0.", "fr Sentence 1.", "fr Sentence 2.", "fr Sentence 3."],
    });
    expect(translator.translate.mock.calls.length).toBe(callsBefore);
  });

  test("retarget_translates_the_running_track_again_in_the_new_target", async () => {
    const { service, load, requests } = setup();
    load(manualTrack(2));
    await service.toggle();
    await service.whenIdle();
    const before = requests().length;

    service.retarget(language("es"));
    await service.whenIdle();

    const after = requests().slice(before);
    expect(after.length).toBeGreaterThan(0);
    expect(after.every((request) => request.target.value === "es")).toBe(true);
  });

  test("stop_turns_off_restores_native_captions_and_cancels_requests", async () => {
    const controlled = controlledTranslator();
    const { service, surface, load, texts } = setup({ translate: controlled.translate });
    load(manualTrack(3));
    const first = controlled.nextCall();
    await service.toggle();
    await first;

    service.stop();
    service.stop();

    expect(controlled.call(0).options.signal?.aborted).toBe(true);
    expect(texts()).toEqual([]);
    expect(surface.nativeHidden).toBe(false);
    expect(surface.restores).toBe(1);
    expect(service.state()).toEqual({ kind: "original" });
  });

  test("user_turning_cc_off_turns_lambe_off", async () => {
    const { service, surface, load, captionsOff, texts } = setup();
    load(manualTrack(2));
    await service.toggle();
    await service.whenIdle();

    captionsOff();

    expect(service.state()).toEqual({ kind: "original" });
    expect(texts()).toEqual([]);
    expect(surface.nativeHidden).toBe(false);
    expect(surface.restores).toBe(0);
  });

  test("video_without_a_cc_button_reports_no_captions", async () => {
    const { service, surface, translator } = setup();
    surface.captionsAvailable = false;

    await service.toggle();

    expect(service.state()).toEqual({ kind: "error", error: noCaptions() });
    expect(surface.nativeHidden).toBe(false);
    expect(translator.translate).not.toHaveBeenCalled();
  });

  test("no_track_within_the_wait_reports_no_captions_until_one_arrives", async () => {
    const { service, surface, load, texts } = setup({ captionWaitMs: 5 });

    await service.toggle();
    const waiting = service.state();
    await new Promise((resolve) => setTimeout(resolve, 20));
    const gaveUp = { state: service.state(), nativeHidden: surface.nativeHidden };
    load(manualTrack(2));
    await service.whenIdle();

    expect(waiting).toEqual({ kind: "translating" });
    expect(gaveUp).toEqual({ state: { kind: "error", error: noCaptions() }, nativeHidden: false });
    expect(noCaptions().message).toBe("This video has no captions to translate.");
    expect(texts()).toEqual(["fr Sentence 0.", "fr Sentence 1."]);
    expect(service.state()).toEqual({ kind: "translated" });
    expect(surface.nativeHidden).toBe(true);
  });

  test("an_empty_reply_makes_the_player_load_the_track_again", async () => {
    const { service, surface, load, failTrack } = setup({ captionRetryMs: 5 });
    await service.toggle();

    failTrack("empty");
    failTrack("empty");
    await sleep(20);
    load(manualTrack(2));
    await service.whenIdle();

    expect(surface.reloads).toBe(1);
    expect(service.state()).toEqual({ kind: "translated" });
  });

  test("a_rate_limit_is_retried_three_times_spaced_then_reported", async () => {
    const { service, surface, failTrack } = setup({ captionRetryMs: 20 });
    await service.toggle();
    const reloads: number[] = [];

    failTrack("rate-limited");
    await sleep(5);
    reloads.push(surface.reloads);
    await sleep(30);
    reloads.push(surface.reloads);
    failTrack("rate-limited");
    await sleep(25);
    reloads.push(surface.reloads);
    await sleep(30);
    reloads.push(surface.reloads);
    failTrack("rate-limited");
    await sleep(110);
    failTrack("rate-limited");

    expect(reloads).toEqual([0, 1, 1, 2]);
    expect(surface.reloads).toBe(3);
    expect(service.state()).toEqual({ kind: "error", error: captionLoadError("rate-limited") });
    expect(surface.nativeHidden).toBe(false);
  });

  test("an_ad_suspends_the_wait_and_the_track_is_asked_again_after_it", async () => {
    const { service, surface, ad, load, failTrack } = setup({
      captionWaitMs: 15,
      captionRetryMs: 1,
    });
    surface.adPlaying = true;
    surface.captionsAvailable = false;
    await service.toggle();

    failTrack("empty");
    await sleep(40);
    const duringAd = { state: service.state(), reloads: surface.reloads };
    surface.captionsAvailable = true;
    ad(false);
    load(manualTrack(2));
    await service.whenIdle();

    expect(duringAd).toEqual({ state: { kind: "translating" }, reloads: 0 });
    expect(surface.reloads).toBe(1);
    expect(service.state()).toEqual({ kind: "translated" });
  });

  test("a_silent_player_is_asked_once_more_before_giving_up", async () => {
    const { service, surface } = setup({ captionWaitMs: 5 });

    await service.toggle();
    await sleep(30);

    expect(surface.reloads).toBe(1);
    expect(service.state()).toEqual({ kind: "error", error: noCaptions() });
  });

  test("track_arriving_in_time_cancels_the_wait", async () => {
    const { service, load } = setup({ captionWaitMs: 5 });

    await service.toggle();
    load(manualTrack(2));
    await service.whenIdle();
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(service.state()).toEqual({ kind: "translated" });
  });

  test("provider_error_sets_error_state_and_keeps_originals", async () => {
    const { service, surface, load, texts } = setup({
      translate: async () => Result.fail(forbidden),
    });
    load(manualTrack(3));

    await service.toggle();
    await service.whenIdle();

    expect(service.state()).toEqual({ kind: "error", error: forbidden });
    expect(texts()).toEqual(["Sentence 0.", "Sentence 1.", "Sentence 2."]);
    expect(surface.nativeHidden).toBe(true);
  });

  test("moving_in_the_video_never_hides_a_failure", async () => {
    const { service, load, seek, translator } = setup({
      aheadMs: 6000,
      translate: async () => Result.fail(forbidden),
    });
    load(manualTrack(20));
    await service.toggle();
    await service.whenIdle();
    const calls = translator.translate.mock.calls.length;

    seek(60000);
    await service.whenIdle();

    expect(service.state()).toEqual({ kind: "error", error: forbidden });
    expect(translator.translate.mock.calls.length).toBe(calls);
  });

  test("retry_after_a_provider_failure_translates_only_what_is_missing", async () => {
    const server = { failAt: 2, calls: 0 };
    const { service, load, sent, texts } = setup({
      translate: async (request) => {
        server.calls += 1;

        return server.calls === server.failAt ? Result.fail(forbidden) : frenchOutcomes(request);
      },
    });
    load(manualTrack(3));
    await service.toggle();
    await service.whenIdle();
    const failed = { state: service.state(), texts: texts() };

    service.retry();
    const retrying = service.state();
    await service.whenIdle();

    expect(failed).toEqual({
      state: { kind: "error", error: forbidden },
      texts: ["fr Sentence 0.", "Sentence 1.", "Sentence 2."],
    });
    expect(retrying).toEqual({ kind: "translating" });
    expect(sent().slice(2).flat()).toEqual(["Sentence 1.", "Sentence 2."]);
    expect(texts()).toEqual(["fr Sentence 0.", "fr Sentence 1.", "fr Sentence 2."]);
  });

  test("retry_after_missing_captions_asks_the_player_for_them_again", async () => {
    const { service, surface, load } = setup({ captionWaitMs: 5 });
    await service.toggle();
    await sleep(30);
    const gaveUp = { state: service.state(), reloads: surface.reloads };

    service.retry();
    load(manualTrack(2));
    await service.whenIdle();

    expect(gaveUp).toEqual({ state: { kind: "error", error: noCaptions() }, reloads: 1 });
    expect(surface.reloads).toBe(2);
    expect(surface.nativeHidden).toBe(true);
    expect(service.state()).toEqual({ kind: "translated" });
  });

  test("retry_tells_whether_a_new_try_is_running", async () => {
    const { service, surface } = setup();
    surface.captionsAvailable = false;
    await service.toggle();

    const refused = service.retry();
    surface.captionsAvailable = true;
    const running = service.retry();
    const again = service.retry();
    service.stop();

    expect([refused, running, again]).toEqual([false, true, false]);
  });

  test("request_brief_carries_generated_flag_and_two_preceding_sentences", async () => {
    const { service, load, requests, sent } = setup({ playhead: 15000, sentencesPerRequest: 2 });
    load(spokenTrack(6));

    await service.toggle();
    service.translateWhole();
    await service.whenIdle();
    const sentence = (index: number): string => `Sentence number ${index} is here.`;

    expect(sent()).toEqual([
      [sentence(3)],
      [sentence(4), sentence(5)],
      [sentence(0), sentence(1)],
      [sentence(2)],
    ]);
    expect(requests().map(({ brief }) => brief)).toMatchObject([
      { ...SPOKEN, preceding: [sentence(1), sentence(2)] },
      { ...SPOKEN, preceding: [sentence(2), sentence(3)] },
      { ...SPOKEN, preceding: [] },
      { ...SPOKEN, preceding: [sentence(0), sentence(1)] },
    ]);
    expect(requests()[0]?.source.unwrap().value).toBe("en");
    expect(requests().every((request) => request.cachePolicy === "use")).toBe(true);
  });

  test("requests_carry_the_known_translation_of_their_terms_within_the_same_video", async () => {
    const { service, load, seek, navigate, requests } = setup({ sentencesPerRequest: 1 });
    const spoken = (video: VideoId, texts: string[]): CaptionTrack => ({
      ...manualTrack(0, { video }),
      units: texts.map((text, index) => ({ ...cue(index, ""), text })),
    });
    const knownFor = (markup: string) =>
      requests().flatMap(({ segments, brief }) =>
        brief.kind === "captions" && segments[0]?.markup === markup ? [brief.known] : [],
      );
    load(spoken(VIDEO, ["The paddle turns.", "Rain falls today.", "One paddle broke."]));

    await service.toggle();
    await service.whenIdle();
    navigate(OTHER);
    load(spoken(OTHER, ["Buy one paddle.", "Nice paddle indeed."]));
    seek(0);
    await service.whenIdle();

    const first = { source: "The paddle turns.", translation: "fr The paddle turns." };

    expect(knownFor("The paddle turns.")).toEqual([[]]);
    expect(knownFor("Rain falls today.")).toEqual([[]]);
    expect(knownFor("One paddle broke.")).toEqual([[first]]);
    expect(knownFor("Buy one paddle.")).toEqual([[]]);
    expect(knownFor("Nice paddle indeed.")).toEqual([
      [{ source: "Buy one paddle.", translation: "fr Buy one paddle." }],
    ]);
  });

  test("sentences_of_a_batch_that_always_fails_stay_original_and_the_rest_is_translated", async () => {
    const { service, load, texts } = setup({
      sentencesPerRequest: 1,
      translate: async (request) =>
        request.segments.some(({ id }) => id === "1") ? Result.fail(broken) : french(request),
    });
    load(manualTrack(4));

    await service.toggle();
    await service.whenIdle();

    expect(texts()).toEqual(["fr Sentence 0.", "Sentence 1.", "fr Sentence 2.", "fr Sentence 3."]);
    expect(service.state()).toEqual({ kind: "translated", untranslated: 1 });
  });

  test("left_out_sentence_is_tried_again_only_near_the_playhead", async () => {
    let healed = false;
    const { service, load, seek, sent, texts } = setup({
      aheadMs: 10_000,
      sentencesPerRequest: 1,
      translate: async (request) =>
        !healed && request.segments.some(({ id }) => id === "8")
          ? Result.fail(broken)
          : french(request),
    });
    load(manualTrack(12));

    await service.toggle();
    service.translateWhole();
    await service.whenIdle();
    const whileFar = sent().filter(([text]) => text === "Sentence 8.").length;
    healed = true;
    seek(40000);
    await service.whenIdle();

    expect(whileFar).toBe(2);
    expect(texts()[8]).toBe("fr Sentence 8.");
    expect(service.state()).toEqual({ kind: "translated" });
  });

  describe("shortening", () => {
    const fastTrack = (count: number): CaptionTrack => ({
      videoId: VIDEO,
      language: language("en"),
      generated: false,
      units: Array.from({ length: count }, (_, index) => ({
        text: `Sentence number ${index}.`,
        startMs: 1000 + index * 2000,
        endMs: 3000 + index * 2000,
      })),
    });

    const wordy = (id: string): string => `La phrase portant le nombre ${id} est vraiment longue.`;

    const brief = (id: string): string => `Une longue phrase, nombre ${id}.`;

    const outcomesWith = (
      request: BatchRequest,
      textOf: (id: string) => string,
    ): Result<SegmentOutcome[], ProviderError> =>
      Result.ok(
        request.segments.map(({ id }) => ({
          id,
          status: "translated",
          markup: textOf(id),
          fromCache: false,
        })),
      );

    const isShortening = (request: BatchRequest): boolean =>
      request.segments.some(({ shortening }) => shortening !== undefined);

    const answering =
      (shorten: Translate): Translate =>
      async (request, options) =>
        isShortening(request) ? shorten(request, options) : outcomesWith(request, wordy);

    const flat = (texts: string[]): string => texts.join(" ").replaceAll("\n", " ");

    test("lines_too_fast_are_asked_again_once_in_batches_with_their_draft", async () => {
      const { service, surface, load, requests, texts, seek } = setup({
        translate: answering(async (request) => outcomesWith(request, brief)),
      });
      surface.brief = { ...BRIEF, title: "Sentence lengths" };
      load(fastTrack(4));

      await service.toggle();
      await service.whenIdle();
      seek(0);
      await service.whenIdle();
      const asked = requests().filter(isShortening);

      expect(asked.map(({ segments }) => segments.map(({ id }) => id))).toEqual([
        ["0", "1", "2"],
        ["3"],
      ]);
      expect(asked.map(({ brief }) => brief)).toMatchObject([
        { topics: ["Sentence"], known: [] },
        { topics: ["Sentence"], known: [] },
      ]);
      expect(asked[0]?.segments[0]).toMatchObject({
        shortening: { maxLength: 30, draft: wordy("0") },
      });
      expect(texts()).toEqual(["0", "1", "2", "3"].map(brief));
      expect(service.state()).toEqual({ kind: "translated" });
    });

    test("full_translation_shows_while_the_short_one_is_awaited", async () => {
      const waiting = Promise.withResolvers<Result<SegmentOutcome[], ProviderError>>();
      const asked = Promise.withResolvers<BatchRequest>();
      const { service, load, texts, surface } = setup({
        translate: answering((request) => {
          asked.resolve(request);

          return waiting.promise;
        }),
      });
      load(fastTrack(2));

      await service.toggle();
      const request = await asked.promise;
      const meanwhile = flat(texts());
      surface.playhead = Option.some(1500);
      waiting.resolve(outcomesWith(request, brief));
      await service.whenIdle();

      expect(meanwhile).toBe(`${wordy("0")} ${wordy("1")}`);
      expect(flat(texts())).toBe(`${wordy("0")} ${brief("1")}`);
    });

    test("short_text_that_loses_a_fact_is_not_shown", async () => {
      const { service, load, texts } = setup({
        translate: answering(async (request) => outcomesWith(request, () => "La phrase courte.")),
      });
      load(fastTrack(1));

      await service.toggle();
      await service.whenIdle();

      expect(flat(texts())).toBe(wordy("0"));
    });

    test("failed_shortening_is_silent_and_not_repeated", async () => {
      const { service, load, texts, requests } = setup({
        translate: answering(async () => Result.fail(forbidden)),
      });
      load(fastTrack(2));

      await service.toggle();
      await service.whenIdle();

      expect(flat(texts())).toBe(`${wordy("0")} ${wordy("1")}`);
      expect(service.state()).toEqual({ kind: "translated" });
      expect(requests().filter(isShortening)).toHaveLength(1);
    });

    test("failed_shortening_is_asked_again_once_the_server_translates_again", async () => {
      let failures = 0;
      const { service, load, texts } = setup({
        aheadMs: 3000,
        translate: answering(async (request) => {
          failures += 1;

          return failures === 1 ? Result.fail(broken) : outcomesWith(request, brief);
        }),
      });
      load(fastTrack(12));

      await service.toggle();
      service.translateWhole();
      await service.whenIdle();

      expect(texts()).toEqual(Array.from({ length: 12 }, (_, index) => brief(`${index}`)));
    });

    test("failed_shortening_waits_for_the_next_activation_when_nothing_is_left_to_translate", async () => {
      let failing = true;
      const { service, load, texts, requests, seek } = setup({
        translate: answering(async (request) =>
          failing ? Result.fail(broken) : outcomesWith(request, brief),
        ),
      });
      load(fastTrack(2));

      await service.toggle();
      await service.whenIdle();
      failing = false;
      seek(0);
      await service.whenIdle();
      const whileOn = requests().filter(isShortening).length;
      await service.toggle();
      await service.toggle();
      await service.whenIdle();

      expect(whileOn).toBe(1);
      expect(texts()).toEqual(["0", "1"].map(brief));
    });

    test("nothing_is_shortened_after_a_failure_that_stops_the_translation", async () => {
      const controlled = controlledTranslator();
      const { service, load, requests } = setup({
        translate: controlled.translate,
        aheadMs: 3000,
      });
      load(fastTrack(6));

      await service.toggle();
      service.translateWhole();
      await flush();
      controlled.call(0).finish(outcomesWith(controlled.call(0).request, wordy));
      await flush();
      controlled.call(2).finish(Result.fail(forbidden));
      await flush();
      controlled.call(1).finish(outcomesWith(controlled.call(1).request, wordy));
      await flush();

      expect(service.state()).toEqual({ kind: "error", error: forbidden });
      expect(requests().filter(isShortening)).toEqual([]);
    });

    test("a_refused_request_never_starts_a_shortening", async () => {
      const controlled = controlledTranslator();
      const { service, surface, load, requests } = setup({
        translate: controlled.translate,
        aheadMs: 3000,
      });
      load(fastTrack(6));

      await service.toggle();
      service.translateWhole();
      await flush();
      controlled.call(0).finish(outcomesWith(controlled.call(0).request, wordy));
      await flush();
      surface.playhead = Option.none();
      controlled.call(1).finish(outcomesWith(controlled.call(1).request, wordy));
      await flush();
      surface.playhead = Option.some(0);
      controlled.call(2).finish(Result.fail(forbidden));
      await service.whenIdle();

      expect(service.state()).toEqual({ kind: "error", error: forbidden });
      expect(requests().filter(isShortening)).toEqual([]);
    });

    test("the_whole_video_is_finished_only_once_nothing_changes_any_more", async () => {
      const shortenings: ControlledCall[] = [];
      const { service, load, seek, texts } = setup({
        playhead: 3500,
        translate: answering(
          (request, options = {}) =>
            new Promise((finish) => {
              shortenings.push({ request, options, finish });
            }),
        ),
      });
      load(fastTrack(4));
      const told: (boolean | undefined)[] = [];
      service.watchTranscript(() => told.push(service.transcript().toUndefined()?.finishing));

      await service.toggle();
      service.translateWhole();
      await flush();
      await flush();
      const whileShortening = {
        pending: statusesOf(service).includes("pending"),
        finishing: service.transcript().unwrap().finishing,
      };
      const [asked] = shortenings;
      asked?.finish(outcomesWith(asked.request, brief));
      await service.whenIdle();
      const atTheEnd = texts();
      const toldLast = told.at(-1);
      seek(0);
      await flush();

      expect(whileShortening).toEqual({ pending: false, finishing: true });
      expect(toldLast).toBe(false);
      expect(service.transcript().unwrap().finishing).toBe(false);
      expect(shortenings).toHaveLength(1);
      expect(texts()).toEqual(atTheEnd);
    });

    test("a_video_translated_as_it_plays_is_not_complete_while_a_sentence_is_shortened", async () => {
      const shortenings: ControlledCall[] = [];
      const { service, load, seek } = setup({
        translate: answering(
          (request, options = {}) =>
            new Promise((finish) => {
              shortenings.push({ request, options, finish });
            }),
        ),
      });
      load(fastTrack(3));
      const told: (boolean | undefined)[] = [];
      service.watchTranscript(() => told.push(service.transcript().toUndefined()?.finishing));

      await service.toggle();
      await flush();
      await flush();
      const whileShortening = service.transcript().unwrap().finishing;
      seek(60_000);

      expect(statusesOf(service)).not.toContain("pending");
      expect(whileShortening).toBe(true);
      expect(shortenings[0]?.options.signal?.aborted).toBe(true);
      expect(told.at(-1)).toBe(false);
    });

    test("stopping_while_only_the_shortening_is_left_ends_at_once", async () => {
      const { service, load, texts } = setup({
        translate: answering(() => new Promise(() => undefined)),
      });
      load(fastTrack(3));

      await service.toggle();
      service.translateWhole();
      await flush();
      await flush();
      const before = { finishing: service.transcript().unwrap().finishing, texts: texts() };
      service.stopWhole();

      expect(before.finishing).toBe(true);
      expect(service.transcript().unwrap().finishing).toBe(false);
      expect(texts()).toEqual(before.texts);
    });

    test("an_ad_never_sends_the_sentences_already_played", async () => {
      const { service, surface, load, requests, texts, seek } = setup({
        playhead: 21500,
        translate: answering(async (request) => {
          if (request.segments.some(({ id }) => id === "11")) surface.playhead = Option.none();

          return outcomesWith(request, brief);
        }),
      });
      const askedIds = (): number[] =>
        requests()
          .filter(isShortening)
          .flatMap(({ segments }) => segments.map(({ id }) => Number(id)));
      load(fastTrack(20));

      await service.toggle();
      await service.whenIdle();
      const duringAd = askedIds();
      seek(24500);
      await service.whenIdle();

      expect(duringAd).toEqual([11, 12, 13]);
      expect(Math.min(...askedIds())).toBe(11);
      expect(texts().slice(12)).toEqual(
        Array.from({ length: 8 }, (_, index) => brief(`${index + 12}`)),
      );
    });

    test("seek_aborts_the_shortening_to_free_the_model", async () => {
      const signals: (AbortSignal | undefined)[] = [];
      const asked = Promise.withResolvers<void>();
      const { service, load, seek } = setup({
        translate: answering((_request, options) => {
          signals.push(options?.signal);
          asked.resolve();

          return new Promise(() => undefined);
        }),
      });
      load(fastTrack(3));

      await service.toggle();
      await asked.promise;
      seek(3500);

      expect(signals[0]?.aborted).toBe(true);
    });
  });

  test("a_live_video_is_refused_without_asking_anything_and_the_next_one_is_translated", async () => {
    const { surface, service, load, navigate, requests, texts } = setup();

    surface.live = true;
    await service.toggle();
    load(manualTrack(2));
    await service.whenIdle();

    expect(service.state()).toEqual({ kind: "error", error: liveVideo() });
    expect({ loads: surface.loads, requests: requests().length }).toEqual({
      loads: 0,
      requests: 0,
    });

    surface.live = false;
    navigate(OTHER);
    load(manualTrack(1, { video: OTHER }));
    await service.whenIdle();

    expect(texts()).toEqual(["fr Sentence 0."]);
  });
});
