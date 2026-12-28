import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { readFileSync } from "node:fs";
import type { CaptionLine } from "@lambe/captions/domain/playback/caption-timeline";
import { YOUTUBE_SELECTORS } from "@lambe/captions/infrastructure/youtube/surface/youtube-selectors";
import { CAPTION_PANEL_TAG, FAILURE_NOTICE_TAG } from "../player/controls-lift";
import { mountCaptionOverlay } from "./caption-overlay";

const FIXTURE = readFileSync(
  new URL(
    "../../../../../../packages/translation/fixtures/youtube/watch-player.html",
    import.meta.url,
  ),
  "utf8",
);

const LINES: CaptionLine[] = [
  {
    startMs: 0,
    endMs: 2000,
    original: "Rivers carve valleys.",
    text: "Les rivières\ncreusent les vallées.",
    translated: true,
    pending: false,
  },
  {
    startMs: 2000,
    endMs: 4000,
    original: "Slowly.",
    text: "Slowly.",
    translated: false,
    pending: true,
  },
  {
    startMs: 4000,
    endMs: 6000,
    original: "[Music]",
    text: "[Music]",
    translated: false,
    pending: false,
  },
];

const flushMutations = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function element(selector: string): Element {
  const found = document.querySelector(selector);

  if (found === null) throw new Error(`fixture lacks ${selector}`);

  return found;
}

function video(): HTMLVideoElement {
  const found = element(YOUTUBE_SELECTORS.video);

  if (!(found instanceof HTMLVideoElement)) throw new Error("fixture video is not a video");

  return found;
}

function placeAt(target: Element, top: number, height: number): void {
  Object.defineProperty(target, "getBoundingClientRect", {
    value: () => new DOMRect(0, top, 800, height),
  });
}

function host(): Element {
  return element("lambe-captions");
}

function hostProperty(name: string): string {
  const found = host();

  return found instanceof HTMLElement ? found.style.getPropertyValue(name) : "";
}

const controlsLift = (): string => hostProperty("--lambe-controls-lift");

function shownText(): string[] {
  const lines = host().shadowRoot?.querySelectorAll(".line") ?? [];

  return [...lines].map((line) => line.textContent ?? "");
}

beforeEach(() => {
  document.body.innerHTML = new DOMParser().parseFromString(FIXTURE, "text/html").body.innerHTML;
});

afterEach(() => {
  document.body.replaceChildren();
});

describe("caption overlay", () => {
  test("overlay_mounts_inside_the_player", async () => {
    const overlay = mountCaptionOverlay(document);

    expect(host().parentNode).toBe(element(YOUTUBE_SELECTORS.player));
    expect(host().shadowRoot?.querySelector("style")?.textContent).toContain(":host");

    host().remove();
    await flushMutations();

    expect(host().parentNode).toBe(element(YOUTUBE_SELECTORS.player));

    overlay.destroy();

    expect(document.querySelector("lambe-captions")).toBeNull();
  });

  test("overlay_shows_active_lines_at_current_time", () => {
    const overlay = mountCaptionOverlay(document);

    video().currentTime = 1;
    overlay.update(LINES);

    expect(shownText()).toEqual(["Les rivières\ncreusent les vallées."]);
    expect(host().shadowRoot?.querySelector("style")?.textContent).toMatch(
      /\.line \{[^}]*white-space: pre;/,
    );

    video().currentTime = 3;
    video().dispatchEvent(new Event("seeked"));

    expect(shownText()).toEqual(["Slowly."]);

    overlay.destroy();
  });

  test("overlay_lifts_when_controls_show", async () => {
    const overlay = mountCaptionOverlay(document);

    expect(host().getAttribute("data-controls")).toBe("hidden");

    element(YOUTUBE_SELECTORS.player).classList.remove(YOUTUBE_SELECTORS.autohideClass);
    await flushMutations();

    expect(host().getAttribute("data-controls")).toBe("shown");

    overlay.destroy();
  });

  test("overlay_clears_the_fullscreen_quick_actions", async () => {
    const player = element(YOUTUBE_SELECTORS.player);
    const quickActions = document.createElement("div");

    quickActions.className = "ytp-fullscreen-quick-actions";
    player.append(quickActions);
    placeAt(player, 0, 544);
    placeAt(element(".ytp-chrome-bottom"), 485, 59);
    placeAt(quickActions, 424, 40);

    const overlay = mountCaptionOverlay(document);

    player.classList.remove(YOUTUBE_SELECTORS.autohideClass);
    await flushMutations();

    expect(controlsLift()).toBe("120px");
    expect(host().shadowRoot?.querySelector("style")?.textContent).toMatch(
      /:host\(\[data-controls="shown"\]\) \.captions \{\s*--lambe-caption-clearance: max\([^;]*var\(--lambe-controls-lift, 0px\)/,
    );

    overlay.destroy();
  });

  test("overlay_is_hidden_while_an_ad_shows", async () => {
    const overlay = mountCaptionOverlay(document);

    expect(host().hasAttribute("data-ad")).toBe(false);

    element(YOUTUBE_SELECTORS.player).classList.add(YOUTUBE_SELECTORS.adShowingClass);
    await flushMutations();

    expect(host().hasAttribute("data-ad")).toBe(true);
    expect(host().shadowRoot?.querySelector("style")?.textContent).toMatch(
      /:host\(\[data-ad\]\)\s*\{\s*display: none;/,
    );

    element(YOUTUBE_SELECTORS.player).classList.remove(YOUTUBE_SELECTORS.adShowingClass);
    await flushMutations();

    expect(host().hasAttribute("data-ad")).toBe(false);

    overlay.destroy();
  });

  test("playback_runs_no_frame_loop_without_lines", () => {
    const frames = spyOn(window, "requestAnimationFrame");
    const overlay = mountCaptionOverlay(document);

    video().dispatchEvent(new Event("play"));
    video().dispatchEvent(new Event("playing"));
    const idle = frames.mock.calls.length;
    overlay.update(LINES);
    video().dispatchEvent(new Event("playing"));

    expect(idle).toBe(0);
    expect(frames.mock.calls.length).toBe(1);

    overlay.destroy();
    frames.mockRestore();
  });

  test("clear_empties_the_overlay", () => {
    const overlay = mountCaptionOverlay(document);

    video().currentTime = 1;
    overlay.update(LINES);
    overlay.clear();

    expect(shownText()).toEqual([]);

    video().dispatchEvent(new Event("seeked"));

    expect(shownText()).toEqual([]);

    overlay.destroy();
  });

  test("a_late_translation_takes_the_place_of_the_original_line", () => {
    const overlay = mountCaptionOverlay(document);
    const classes = (): string[] =>
      [...(host().shadowRoot?.querySelectorAll(".captions > *") ?? [])].map(
        (line) => line.className,
      );
    const translated = LINES.map((line) =>
      line.pending ? { ...line, text: "Lentement.", translated: true, pending: false } : line,
    );

    video().currentTime = 3;
    overlay.update(LINES);

    expect([shownText(), classes()]).toEqual([["Slowly."], ["line"]]);

    overlay.update(translated);

    expect([shownText(), classes()]).toEqual([["Lentement."], ["line arrived"]]);

    video().currentTime = 1;
    video().dispatchEvent(new Event("seeked"));

    expect(classes()).toEqual(["line"]);

    overlay.destroy();
  });

  test("a_caption_wider_than_the_player_shrinks_until_it_fits", () => {
    const overlay = mountCaptionOverlay(document);
    const box = host().shadowRoot?.querySelector(".captions");
    const fit = (): string => {
      const found = host();

      return found instanceof HTMLElement
        ? found.style.getPropertyValue("--lambe-caption-fit")
        : "";
    };

    Object.defineProperty(host(), "clientWidth", { value: 400 });
    Object.defineProperty(box, "offsetWidth", { value: 300, configurable: true });
    video().currentTime = 1;
    overlay.update(LINES);

    expect(fit()).toBe("");

    Object.defineProperty(box, "offsetWidth", { value: 800, configurable: true });
    overlay.restyle({ size: "largest", background: "none" });

    expect(Number(fit()) * 800).toBeLessThan(400);
    expect(Number(fit()) * 800).toBeGreaterThan(380);

    overlay.destroy();
  });

  test("captions_clear_the_open_style_panel_even_when_the_controls_hide", async () => {
    const player = element(YOUTUBE_SELECTORS.player);
    const overlay = mountCaptionOverlay(document);
    const panel = document.createElement(CAPTION_PANEL_TAG);

    placeAt(player, 0, 544);
    placeAt(panel, 380, 100);
    player.append(panel);
    await flushMutations();

    expect(host().getAttribute("data-controls")).toBe("shown");
    expect(controlsLift()).toBe("164px");

    overlay.destroy();
  });

  test("captions_stay_below_the_failure_notice_while_it_shows", async () => {
    const player = element(YOUTUBE_SELECTORS.player);
    const overlay = mountCaptionOverlay(document);
    const notice = document.createElement(FAILURE_NOTICE_TAG);
    const drop = (): string => hostProperty("--lambe-notice-drop");

    placeAt(player, 100, 544);
    placeAt(notice, 112, 54);
    player.append(notice);
    await flushMutations();

    expect(drop()).toBe("66px");

    notice.remove();
    await flushMutations();

    expect(drop()).toBe("0px");

    overlay.destroy();
  });
});
