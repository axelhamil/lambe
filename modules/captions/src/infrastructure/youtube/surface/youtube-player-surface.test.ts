import { afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { readFileSync } from "node:fs";
import type { Option } from "@lambe/kernel/option";
import type { CaptionLoadFailure } from "../../../application/caption-load-error";
import type { CaptionSurfaceListener } from "../../../application/ports/caption-surface";
import type { CaptionTrack } from "../../../domain/sentence/caption-track";
import type { VideoId } from "../../../domain/sentence/value-objects/video-id.vo";
import { answerVideoQuestions } from "../player/player-video-relay";
import { PlayerVideoSource } from "../player/player-video-source";
import { createTimedtextRelay } from "../timedtext/timedtext-relay";
import { YoutubePlayerSurface } from "./youtube-player-surface";
import { YOUTUBE_SELECTORS } from "./youtube-selectors";

const VIDEO = "dQw4w9WgXcQ";

const OTHER_VIDEO = "a-b_C1d2E3f";

const FIXTURE = readFileSync(
  new URL(
    "../../../../../../packages/translation/fixtures/youtube/watch-player.html",
    import.meta.url,
  ),
  "utf8",
);

const TRACK_BODY = JSON.stringify({
  events: [{ tStartMs: 0, dDurationMs: 1500, segs: [{ utf8: "Rivers carve valleys." }] }],
});

const timedtextUrl = (video: string): string =>
  `https://www.youtube.com/api/timedtext?v=${video}&lang=en&fmt=json3`;

interface Recorded {
  tracks: CaptionTrack[];
  playheads: [Option<number>, boolean][];
  navigations: Option<VideoId>[];
  captionsOff: number;
  failures: CaptionLoadFailure[];
  ads: boolean[];
}

const recorder = (): { listener: CaptionSurfaceListener; recorded: Recorded } => {
  const recorded: Recorded = {
    tracks: [],
    playheads: [],
    navigations: [],
    captionsOff: 0,
    failures: [],
    ads: [],
  };

  return {
    recorded,
    listener: {
      onTrack: (track) => recorded.tracks.push(track),
      onPlayhead: (ms, seeked) => recorded.playheads.push([ms, seeked]),
      onNavigate: (videoId) => recorded.navigations.push(videoId),
      onTrackFailure: (failure) => recorded.failures.push(failure),
      onAd: (showing) => recorded.ads.push(showing),
      onCaptionsOff: () => {
        recorded.captionsOff += 1;
      },
    },
  };
};

const visit = (path: string): void => {
  window.location.href = "https://www.youtube.com/";
  window.history.replaceState(null, "", path);
};

const watchPage = (path = `/watch?v=${VIDEO}`) => {
  visit(path);
  const doc = new DOMParser().parseFromString(FIXTURE, "text/html");
  const surface = new YoutubePlayerSurface({
    doc,
    window,
    videos: new PlayerVideoSource(doc),
    log: { debug: () => undefined },
  });
  const element = (selector: string): Element => {
    const found = doc.querySelector(selector);

    if (found === null) throw new Error(`fixture lacks ${selector}`);

    return found;
  };

  return { doc, surface, element };
};

const simulateYoutubeCcButton = (button: Element): { clicks: () => number } => {
  let clicks = 0;
  button.addEventListener("click", () => {
    clicks += 1;
    const pressed = button.getAttribute("aria-pressed") === "true";
    button.setAttribute("aria-pressed", String(!pressed));
  });

  return { clicks: () => clicks };
};

const addPreviewPlayer = (doc: Document): { video: Element; button: Element } => {
  const preview = doc.createElement("div");

  preview.id = "inline-preview-player";
  preview.className = "html5-video-player";
  preview.innerHTML =
    '<video class="video-stream html5-main-video"></video>' +
    '<button class="ytp-subtitles-button" aria-pressed="true"></button>';
  doc.body.append(preview);
  const video = preview.querySelector("video");
  const button = preview.querySelector("button");

  if (video === null || button === null) throw new Error("preview player is incomplete");

  return { video, button };
};

const flushMutations = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

const plainPlayhead = (playhead: [Option<number>, boolean]): [number | undefined, boolean] => [
  playhead[0].toUndefined(),
  playhead[1],
];

describe("YoutubePlayerSurface", () => {
  let debug: ReturnType<typeof spyOn>;

  beforeEach(() => {
    debug = spyOn(console, "debug").mockImplementation(() => undefined);
  });

  afterEach(() => {
    debug.mockRestore();
  });

  test("reads_video_id_title_channel_and_description", () => {
    const { surface } = watchPage(`/watch?v=${VIDEO}&t=42s`);

    expect(
      surface
        .videoId()
        .map((id) => id.value)
        .toUndefined(),
    ).toBe(VIDEO);
    expect(surface.readBrief()).toEqual({
      kind: "captions",
      host: "www.youtube.com",
      url: `https://www.youtube.com/watch?v=${VIDEO}&t=42s`,
      title: "How rivers shape valleys",
      channel: "Earth Lab",
      description: "A short look at how water carves the land over thousands of years.",
    });
  });

  test("brief_ignores_metadata_of_the_previous_video", () => {
    const { surface } = watchPage(`/watch?v=${OTHER_VIDEO}`);

    expect(surface.readBrief()).toEqual({
      kind: "captions",
      host: "www.youtube.com",
      url: `https://www.youtube.com/watch?v=${OTHER_VIDEO}`,
      title: "",
      channel: "",
      description: "",
    });
  });

  test("non_watch_page_has_no_video_id", () => {
    for (const path of [`/results?search_query=rivers&v=${VIDEO}`, "/shorts/", "/watch"]) {
      const { surface } = watchPage(path);

      expect(surface.videoId().isNone()).toBe(true);
    }
  });

  test("ad_showing_reports_no_playhead", () => {
    const { surface, element } = watchPage();
    const { listener, recorded } = recorder();
    const video = element(YOUTUBE_SELECTORS.video);
    surface.watch(listener);
    if (video instanceof HTMLVideoElement) video.currentTime = 12.5;

    video.dispatchEvent(new Event("timeupdate"));
    element(YOUTUBE_SELECTORS.player).classList.add("ad-showing");
    video.dispatchEvent(new Event("timeupdate"));

    expect(recorded.playheads.map(plainPlayhead)).toEqual([
      [12500, false],
      [undefined, false],
    ]);
    expect(surface.playheadMs().isNone()).toBe(true);
  });

  test("seeking_keeps_the_video_paused_and_never_moves_an_ad", () => {
    const { surface, element } = watchPage();
    const video = element(YOUTUBE_SELECTORS.video);

    surface.seekTo(12345);

    expect(surface.playheadMs().toUndefined()).toBe(12345);
    expect(video instanceof HTMLVideoElement && video.paused).toBe(true);

    element(YOUTUBE_SELECTORS.player).classList.add("ad-showing");
    surface.seekTo(500);
    element(YOUTUBE_SELECTORS.player).classList.remove("ad-showing");

    expect(surface.playheadMs().toUndefined()).toBe(12345);
  });

  test("seeked_is_flagged", () => {
    const { surface, element } = watchPage();
    const { listener, recorded } = recorder();
    const video = element(YOUTUBE_SELECTORS.video);
    surface.watch(listener);

    video.dispatchEvent(new Event("timeupdate"));
    video.dispatchEvent(new Event("seeked"));

    expect(recorded.playheads.map(plainPlayhead)).toEqual([
      [0, false],
      [0, true],
    ]);
  });

  test("navigate_finish_reports_the_new_video", () => {
    const { doc, surface } = watchPage();
    const { listener, recorded } = recorder();
    surface.watch(listener);

    window.history.replaceState(null, "", `/watch?v=${OTHER_VIDEO}`);
    doc.dispatchEvent(new Event("yt-navigate-finish"));
    window.history.replaceState(null, "", "/");
    doc.dispatchEvent(new Event("yt-navigate-finish"));

    expect(recorded.navigations.map((id) => id.map((value) => value.value).toUndefined())).toEqual([
      OTHER_VIDEO,
      undefined,
    ]);
  });

  test("track_of_another_video_is_dropped", () => {
    const { doc, surface } = watchPage();
    const { listener, recorded } = recorder();
    const relay = createTimedtextRelay(doc);
    relay.publish({ url: timedtextUrl(OTHER_VIDEO), body: TRACK_BODY });
    surface.watch(listener);

    relay.publish({ url: timedtextUrl(VIDEO), body: "not json" });
    relay.publish({ url: timedtextUrl(VIDEO), body: TRACK_BODY });

    expect(recorded.tracks.map((track) => track.videoId.value)).toEqual([VIDEO]);
    expect(recorded.tracks[0]?.units).toEqual([
      { text: "Rivers carve valleys.", startMs: 0, endMs: 1500 },
    ]);
  });

  test("load_captions_clicks_cc_only_when_off_and_restore_undoes_it", async () => {
    const off = watchPage();
    const offButton = off.element(YOUTUBE_SELECTORS.subtitlesButton);
    const offCc = simulateYoutubeCcButton(offButton);
    const { listener, recorded } = recorder();
    off.surface.watch(listener);

    off.surface.loadCaptions();
    off.surface.loadCaptions();
    expect(offButton.getAttribute("aria-pressed")).toBe("true");
    off.surface.restoreCaptions();
    await flushMutations();

    expect(offCc.clicks()).toBe(2);
    expect(offButton.getAttribute("aria-pressed")).toBe("false");
    expect(recorded.captionsOff).toBe(0);

    const on = watchPage();
    const onButton = on.element(YOUTUBE_SELECTORS.subtitlesButton);
    onButton.setAttribute("aria-pressed", "true");
    const onCc = simulateYoutubeCcButton(onButton);

    on.surface.loadCaptions();
    on.surface.restoreCaptions();

    expect(onCc.clicks()).toBe(0);
    expect(onButton.getAttribute("aria-pressed")).toBe("true");
  });

  test("load_captions_reports_whether_the_player_has_captions", () => {
    const off = watchPage();
    simulateYoutubeCcButton(off.element(YOUTUBE_SELECTORS.subtitlesButton));
    const disabled = watchPage();
    disabled.element(YOUTUBE_SELECTORS.subtitlesButton).setAttribute("aria-disabled", "true");
    const missing = watchPage();
    missing.element(YOUTUBE_SELECTORS.subtitlesButton).remove();

    expect(off.surface.loadCaptions()).toBe(true);
    expect(off.surface.loadCaptions()).toBe(true);
    expect(disabled.surface.loadCaptions()).toBe(false);
    expect(missing.surface.loadCaptions()).toBe(false);
  });

  test("user_turning_cc_off_is_reported", async () => {
    const { surface, element } = watchPage();
    const button = element(YOUTUBE_SELECTORS.subtitlesButton);
    const cc = simulateYoutubeCcButton(button);
    const { listener, recorded } = recorder();
    surface.watch(listener);
    surface.loadCaptions();
    await flushMutations();

    if (button instanceof HTMLElement) button.click();
    await flushMutations();
    surface.restoreCaptions();

    expect(recorded.captionsOff).toBe(1);
    expect(cc.clicks()).toBe(2);
  });

  test("the_player_resetting_cc_between_two_videos_is_not_the_user_turning_it_off", async () => {
    const { doc, surface, element } = watchPage();
    const button = element(YOUTUBE_SELECTORS.subtitlesButton);
    const cc = simulateYoutubeCcButton(button);
    const { listener, recorded } = recorder();
    surface.watch(listener);
    surface.loadCaptions();
    await flushMutations();

    window.history.replaceState(null, "", `/watch?v=${OTHER_VIDEO}`);
    button.setAttribute("aria-pressed", "false");
    await flushMutations();
    button.setAttribute("aria-pressed", "true");
    doc.dispatchEvent(new Event("yt-navigate-finish"));
    await flushMutations();

    expect(recorded.captionsOff).toBe(0);

    surface.restoreCaptions();
    await flushMutations();

    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(cc.clicks()).toBe(2);

    surface.loadCaptions();
    await flushMutations();
    if (button instanceof HTMLElement) button.click();
    await flushMutations();

    expect(recorded.captionsOff).toBe(1);
  });

  test("the_player_stopping_on_the_way_home_is_not_the_user_turning_cc_off", async () => {
    const { doc, surface, element } = watchPage();
    const button = element(YOUTUBE_SELECTORS.subtitlesButton);
    simulateYoutubeCcButton(button);
    const { listener, recorded } = recorder();
    surface.watch(listener);
    surface.loadCaptions();
    await flushMutations();

    window.history.replaceState(null, "", "/");
    doc.dispatchEvent(new Event("yt-navigate-finish"));
    button.setAttribute("aria-pressed", "false");
    await flushMutations();

    expect(recorded.captionsOff).toBe(0);
  });

  test("leaving_the_page_never_leaves_youtube_with_the_captions_lambe_turned_on", () => {
    const { surface, element } = watchPage();
    const button = element(YOUTUBE_SELECTORS.subtitlesButton);
    simulateYoutubeCcButton(button);
    const stop = surface.watch(recorder().listener);
    surface.loadCaptions();

    window.dispatchEvent(new Event("pagehide"));

    expect(button.getAttribute("aria-pressed")).toBe("false");
    stop();
  });

  test("ignored_restore_click_does_not_swallow_the_next_cc_off", async () => {
    const { surface, element } = watchPage();
    const button = element(YOUTUBE_SELECTORS.subtitlesButton);
    const player = { ignoresClicks: false };
    button.addEventListener("click", () => {
      if (player.ignoresClicks) return;

      const pressed = button.getAttribute("aria-pressed") === "true";
      button.setAttribute("aria-pressed", String(!pressed));
    });
    const { listener, recorded } = recorder();
    surface.watch(listener);
    surface.loadCaptions();
    await flushMutations();

    player.ignoresClicks = true;
    surface.restoreCaptions();
    await flushMutations();
    player.ignoresClicks = false;
    surface.loadCaptions();
    button.setAttribute("aria-pressed", "false");
    await flushMutations();

    expect(recorded.captionsOff).toBe(1);
  });

  test("empty_and_rate_limited_replies_of_the_video_are_reported_as_failures", () => {
    const { doc, surface } = watchPage();
    const { listener, recorded } = recorder();
    const relay = createTimedtextRelay(doc);
    surface.watch(listener);

    relay.publish({ url: timedtextUrl(OTHER_VIDEO), body: "" });
    relay.publish({ url: timedtextUrl(OTHER_VIDEO), body: "", status: 429 });
    relay.publish({ url: timedtextUrl(VIDEO), body: "" });
    relay.publish({ url: timedtextUrl(VIDEO), body: "", status: 429 });

    expect(recorded.failures).toEqual(["empty", "rate-limited"]);
    expect(recorded.tracks).toEqual([]);
  });

  test("a_failure_is_not_replayed_to_a_late_listener", () => {
    const { doc, surface } = watchPage();
    const { listener, recorded } = recorder();
    const relay = createTimedtextRelay(doc);
    relay.publish({ url: timedtextUrl(VIDEO), body: TRACK_BODY });
    for (let index = 0; index < 4; index += 1)
      relay.publish({ url: timedtextUrl(VIDEO), body: "", status: 429 });

    surface.watch(listener);

    expect(recorded.tracks).toHaveLength(1);
    expect(recorded.failures).toEqual([]);
  });

  test("a_hover_preview_moves_no_playhead_and_turns_nothing_off", async () => {
    const { doc, surface } = watchPage();
    const { listener, recorded } = recorder();
    surface.watch(listener);
    const preview = addPreviewPlayer(doc);

    preview.video.dispatchEvent(new Event("timeupdate"));
    preview.video.dispatchEvent(new Event("seeked"));
    preview.button.setAttribute("aria-pressed", "false");
    await flushMutations();

    expect(recorded.playheads).toEqual([]);
    expect(recorded.captionsOff).toBe(0);
  });

  test("the_start_and_end_of_an_ad_are_reported_once", async () => {
    const { surface, element } = watchPage();
    const { listener, recorded } = recorder();
    const player = element(YOUTUBE_SELECTORS.player);
    surface.watch(listener);

    player.classList.add(YOUTUBE_SELECTORS.adShowingClass);
    await flushMutations();
    player.classList.remove(YOUTUBE_SELECTORS.autohideClass);
    await flushMutations();
    player.classList.remove(YOUTUBE_SELECTORS.adShowingClass);
    await flushMutations();

    expect(recorded.ads).toEqual([true, false]);
  });

  test("reloading_the_captions_turns_them_off_and_on_without_reporting_it", async () => {
    const { surface, element } = watchPage();
    const button = element(YOUTUBE_SELECTORS.subtitlesButton);
    button.setAttribute("aria-pressed", "true");
    const cc = simulateYoutubeCcButton(button);
    const { listener, recorded } = recorder();
    surface.watch(listener);

    surface.reloadCaptions();
    await flushMutations();
    surface.restoreCaptions();

    expect(cc.clicks()).toBe(2);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(recorded.captionsOff).toBe(0);
  });

  test("hide_native_hides_the_caption_container", () => {
    const { doc, surface, element } = watchPage();
    const container = element(YOUTUBE_SELECTORS.captionContainer);

    surface.hideNative(true);
    surface.hideNative(true);

    expect(window.getComputedStyle(container).display).toBe("none");
    expect(doc.querySelectorAll("style#lambe-youtube").length).toBe(1);

    surface.hideNative(false);

    expect(window.getComputedStyle(container).display).not.toBe("none");
  });
});

const pageOf = (name: string): string =>
  readFileSync(
    new URL(
      `../../../../../../packages/translation/fixtures/youtube/${name}.html`,
      import.meta.url,
    ),
    "utf8",
  );

const openPlayer = (path: string, fixture: string, selector: string) => {
  visit(path);
  document.body.innerHTML = new DOMParser().parseFromString(
    pageOf(fixture),
    "text/html",
  ).body.innerHTML;

  const player = document.querySelector(selector);
  const open = { video: VIDEO, live: false, subtitles: false, toggles: 0 };

  if (player === null) throw new Error(`fixture lacks ${selector}`);

  Object.assign(player, {
    getPlayerResponse: () => ({
      videoDetails: {
        videoId: open.video,
        author: "Earth Lab",
        title: "Rivers in a minute",
        shortDescription: "Water carves.",
        isLive: open.live,
      },
      captions: { playerCaptionsTracklistRenderer: { captionTracks: [{ languageCode: "en" }] } },
    }),
    isSubtitlesOn: () => open.subtitles,
    toggleSubtitles: () => {
      open.subtitles = !open.subtitles;
      open.toggles += 1;
    },
  });

  const { listener, recorded } = recorder();
  const surface = new YoutubePlayerSurface({
    doc: document,
    window,
    videos: new PlayerVideoSource(document),
    log: { debug: () => undefined },
  });
  const stop = surface.watch(listener);
  const play = (): void => {
    player.querySelector("video")?.dispatchEvent(new Event("timeupdate"));
  };

  return { surface, recorded, open, player, play, stop };
};

describe("YoutubePlayerSurface outside the watch page", () => {
  beforeAll(() => answerVideoQuestions(document));

  afterEach(() => document.body.replaceChildren());

  test("a_short_is_read_and_captioned_through_the_player_it_shows", () => {
    const { surface, open, player, stop } = openPlayer(
      `/shorts/${VIDEO}`,
      "shorts-player",
      "#shorts-player",
    );

    expect(surface.readBrief()).toMatchObject({
      title: "Rivers in a minute",
      channel: "Earth Lab",
      description: "Water carves.",
    });
    expect(surface.loadCaptions()).toBe(true);
    expect(open.subtitles).toBe(true);

    surface.hideNative(true);

    expect(player.classList.contains(YOUTUBE_SELECTORS.nativeHiddenClass)).toBe(true);

    surface.reloadCaptions();

    expect(open.toggles).toBe(3);

    surface.restoreCaptions();

    expect(open.subtitles).toBe(false);
    stop();
  });

  test("captions_loaded_before_the_next_short_opens_are_not_lost", () => {
    const { recorded, stop } = openPlayer(`/shorts/${VIDEO}`, "shorts-player", "#shorts-player");
    const relay = createTimedtextRelay(document);

    relay.publish({ url: timedtextUrl(OTHER_VIDEO), body: TRACK_BODY });

    expect(recorded.tracks).toEqual([]);

    window.history.replaceState(null, "", `/shorts/${OTHER_VIDEO}`);
    document.dispatchEvent(new Event(YOUTUBE_SELECTORS.navigateFinishEvent));

    expect(recorded.tracks.map((track) => track.videoId.value)).toEqual([OTHER_VIDEO]);
    stop();
  });

  test("captions_turned_off_in_a_player_without_a_button_are_reported", () => {
    const { surface, recorded, open, play, stop } = openPlayer(
      `/shorts/${VIDEO}`,
      "shorts-player",
      "#shorts-player",
    );

    surface.loadCaptions();
    play();
    open.subtitles = false;
    play();
    play();

    expect(recorded.captionsOff).toBe(1);
    stop();
  });

  test("an_embedded_playlist_reports_each_video_it_opens_once", () => {
    const { recorded, open, play, stop } = openPlayer(
      "/embed/videoseries?list=PL1",
      "embedded-player",
      "#movie_player",
    );

    play();
    play();
    open.video = OTHER_VIDEO;
    play();

    expect(recorded.navigations.map((id) => id.map(({ value }) => value).toUndefined())).toEqual([
      VIDEO,
      OTHER_VIDEO,
    ]);
    stop();
  });

  test("only_a_video_still_on_air_is_live", () => {
    const { surface, open, stop } = openPlayer(
      `/embed/${VIDEO}`,
      "embedded-player",
      "#movie_player",
    );

    expect(surface.isLive()).toBe(false);

    open.live = true;

    expect(surface.isLive()).toBe(true);
    stop();
  });
});
