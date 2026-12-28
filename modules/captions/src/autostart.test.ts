import { describe, expect, test } from "bun:test";
import { EventBus } from "@lambe/kernel/event-bus";
import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type { BatchRequest } from "@lambe/translation/domain/contract/batch-request";
import {
  type ProviderError,
  providerError,
} from "@lambe/translation/domain/contract/provider-error";
import type { SegmentOutcome } from "@lambe/translation/domain/contract/segment";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { CaptionSurfaceListener } from "./application/ports/caption-surface";
import { InMemoryCaptionSurface } from "./application/testing/in-memory-caption-surface";
import { type CaptionsDeps, createCaptions } from "./captions.module";
import type { AutostartRule } from "./domain/playback/autostart-rule";
import { noCaptions } from "./domain/playback/caption-error";
import { ChannelId } from "./domain/playback/value-objects/channel-id.vo";
import type { WatchedVideo } from "./domain/playback/watched-video";
import { VideoId } from "./domain/sentence/value-objects/video-id.vo";

const language = (code: string): LanguageCode => LanguageCode.create(code).getValue();

const channel = (letter: string): ChannelId =>
  ChannelId.create(`UC${letter.repeat(22)}`).getValue();

const watched = (
  id: string,
  options: { channel?: string; languages?: string[]; live?: boolean } = {},
) => ({
  id: VideoId.create(id.repeat(11)).getValue(),
  channel: Option.some({ id: channel(options.channel ?? "x"), name: "Earth Lab" }),
  title: "",
  author: "Earth Lab",
  description: "",
  live: options.live ?? false,
  originalLanguages: (options.languages ?? ["en"]).map(language),
});

const FIRST = watched("a");

const SECOND = watched("b");

const ALWAYS: AutostartRule = { always: true, channels: [], target: language("fr") };

const unreachable = providerError("PROVIDER_UNREACHABLE", "No model server.");

const french = (request: BatchRequest): Result<SegmentOutcome[], ProviderError> =>
  Result.ok(
    request.segments.map(({ id, markup }) => ({
      id,
      status: "translated",
      markup: `fr ${markup}`,
      fromCache: false,
    })),
  );

function autostartActions(deps: CaptionsDeps) {
  const module = createCaptions(deps);
  const autostart = {
    attach: () => module.watchPlayer(),
    toggle: async () => module.toggleCaptions.execute(),
    retry: () => module.retryCaptions.execute(),
    startNow: () => module.startFromRule.execute(),
    follow: (rule: Option<AutostartRule>) =>
      module.changeAutostartRule.execute(
        rule.map(({ always, channels, target }) => ({
          always,
          channels: channels.map(({ value }) => value),
          target: target.value,
        })),
      ),
  };

  return { captions: module.view, autostart };
}

function setup(
  options: {
    rule?: Option<AutostartRule>;
    video?: WatchedVideo;
    serverDown?: boolean;
    waitMs?: number;
  } = {},
) {
  const page = { video: options.video ?? FIRST };
  const surface = new InMemoryCaptionSurface(Option.some(page.video.id), Option.some(0), {
    kind: "captions",
    host: "www.youtube.com",
    url: "https://www.youtube.com/watch",
    title: "",
    channel: "",
    description: "",
  });
  const { captions, autostart } = autostartActions({
    surface,
    display: { update: () => undefined, clear: () => undefined },
    translator: {
      translate: async (request) =>
        options.serverDown ? Result.fail(unreachable) : french(request),
    },
    capacity: { concurrency: () => Option.some(1) },
    target: language("fr"),
    maxConcurrency: 1,
    sentencesPerRequest: 3,
    aheadMs: 10000,
    captionWaitMs: options.waitMs ?? 5,
    captionRetryMs: 1,
    pause: async () => undefined,
    videos: { current: () => Option.some(page.video) },
    warmUp: () => undefined,
    events: new EventBus(),
  });
  const states: string[] = [];
  const emit = (event: (listener: CaptionSurfaceListener) => void): void => {
    for (const listener of surface.listeners) event(listener);
  };
  const play = (): void => emit((listener) => listener.onPlayhead(surface.playhead, false));
  const open = (video: WatchedVideo): void => {
    page.video = video;
    surface.video = Option.some(video.id);
    emit((listener) => listener.onNavigate(surface.video));
    play();
  };
  const deliver = (): void =>
    emit((listener) =>
      listener.onTrack({
        videoId: page.video.id,
        language: language("en"),
        generated: false,
        units: [{ text: "Rivers carve valleys.", startMs: 0, endMs: 4000 }],
      }),
    );
  const refuse = (): void => emit((listener) => listener.onTrackFailure("empty"));
  const captionsOff = (): void => emit((listener) => listener.onCaptionsOff());
  const running = (): boolean => captions.state().kind !== "original";

  captions.subscribe((state) => states.push(state.kind));
  autostart.attach();
  autostart.follow(options.rule ?? Option.some(ALWAYS));
  play();

  return {
    surface,
    captions,
    autostart,
    states,
    play,
    open,
    deliver,
    refuse,
    captionsOff,
    running,
  };
}

const elapse = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe("autostart", () => {
  test("without_a_rule_nothing_starts", () => {
    expect(setup({ rule: Option.none() }).running()).toBe(false);
    expect(setup({ rule: Option.some({ ...ALWAYS, always: false }) }).running()).toBe(false);
  });

  test("a_live_video_never_starts_on_its_own", () => {
    const { running, surface } = setup({ video: watched("l", { live: true }) });

    expect(running()).toBe(false);
    expect(surface.loads).toBe(0);
  });

  test("a_channel_rule_starts_the_videos_of_that_channel_only", () => {
    const rule = Option.some({ ...ALWAYS, always: false, channels: [channel("x")] });
    const { open, running } = setup({ rule });

    expect(running()).toBe(true);

    open(watched("b", { channel: "y" }));

    expect(running()).toBe(false);

    open(watched("c", { channel: "x" }));

    expect(running()).toBe(true);
  });

  test("a_video_already_in_the_target_language_or_without_captions_is_left_alone", () => {
    for (const languages of [["fr"], ["fr-CA"], ["es", "fr"], []]) {
      const { running, surface } = setup({ video: watched("a", { languages }) });

      expect(running()).toBe(false);
      expect(surface.loads).toBe(0);
    }
  });

  test("it_waits_for_the_end_of_an_ad", () => {
    const { surface, open, play, running } = setup();
    surface.adPlaying = true;

    open(SECOND);

    expect(running()).toBe(false);

    surface.adPlaying = false;
    play();

    expect(running()).toBe(true);
  });

  test("it_waits_for_a_player_that_is_not_ready", () => {
    const { surface, states, open, play, running } = setup();
    surface.captionsAvailable = false;

    open(SECOND);

    expect(running()).toBe(false);
    expect(states).not.toContain("error");

    surface.captionsAvailable = true;
    play();

    expect(running()).toBe(true);
  });

  test("a_stop_by_the_user_holds_for_that_video_only", async () => {
    const byButton = setup();
    await byButton.autostart.toggle();
    byButton.play();

    const byPlayer = setup();
    byPlayer.captionsOff();
    byPlayer.play();

    for (const { running, open } of [byButton, byPlayer]) {
      expect(running()).toBe(false);

      open(SECOND);

      expect(running()).toBe(true);

      open(FIRST);

      expect(running()).toBe(false);
    }
  });

  test("captions_that_never_come_end_an_automatic_start_in_silence", async () => {
    const { states, play, running } = setup();

    await elapse(30);
    play();

    expect(running()).toBe(false);
    expect(states).not.toContain("error");
  });

  test("the_same_silence_is_reported_after_a_click", async () => {
    const { autostart, captions } = setup({ rule: Option.none() });

    await autostart.toggle();
    await elapse(30);

    expect(captions.state()).toEqual({ kind: "error", error: noCaptions() });
  });

  test("a_server_failure_shows_once_per_video", async () => {
    const { captions, states, deliver, open, running } = setup({ serverDown: true });
    deliver();
    await captions.whenIdle();

    expect(captions.state()).toEqual({ kind: "error", error: unreachable });

    open(watched("b", { languages: [] }));
    open(FIRST);

    expect(running()).toBe(false);
    expect(states.filter((state) => state === "error")).toHaveLength(1);
  });

  test("a_failure_the_user_repairs_no_longer_holds_the_video", async () => {
    const server = { serverDown: true };
    const { autostart, captions, deliver, open, running } = setup(server);
    deliver();
    await captions.whenIdle();

    server.serverDown = false;
    autostart.retry();
    await captions.whenIdle();
    open(watched("b", { languages: [] }));
    open(FIRST);

    expect(running()).toBe(true);
  });

  test("captions_turned_off_by_the_page_leaving_a_video_hold_nothing", () => {
    const { surface, captionsOff, open, running } = setup();

    surface.video = Option.some(SECOND.id);
    captionsOff();
    open(SECOND);
    open(FIRST);

    expect(running()).toBe(true);
  });

  test("once_the_user_retries_an_automatic_start_its_silence_is_reported", async () => {
    const { autostart, captions, refuse } = setup({ waitMs: 40 });

    for (let refusal = 0; refusal < 4; refusal += 1) {
      refuse();
      await elapse(10);
    }

    autostart.retry();
    await elapse(120);

    expect(captions.state()).toEqual({ kind: "error", error: noCaptions() });
  });

  test("a_navigation_to_the_video_already_playing_changes_nothing", () => {
    const { surface, open } = setup();

    open(FIRST);

    expect(surface.loads).toBe(1);
    expect(surface.restores).toBe(0);
  });

  test("turning_the_rule_on_from_the_player_starts_a_paused_or_stopped_video", async () => {
    const { autostart, running } = setup({ rule: Option.none() });
    await autostart.toggle();
    await autostart.toggle();

    autostart.follow(Option.some(ALWAYS));
    autostart.startNow();

    expect(running()).toBe(true);
  });
});
