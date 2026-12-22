import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { readFileSync } from "node:fs";
import type { CaptionLine } from "@lambe/translation/domain/caption/caption-timeline";
import { providerError } from "@lambe/translation/domain/provider/provider-error";
import { YOUTUBE_SELECTORS } from "@lambe/translation/infrastructure/youtube/youtube-selectors";
import { fakeUiText } from "../i18n/testing/fake-ui-text";
import { mountCaptionOverlay } from "./caption-overlay";
import { CAPTION_PANEL_TAG } from "./controls-lift";

const FIXTURE = readFileSync(
  new URL("../../../../packages/translation/fixtures/youtube/watch-player.html", import.meta.url),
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

function controlsLift(): string {
  const found = host();

  return found instanceof HTMLElement ? found.style.getPropertyValue("--lambe-controls-lift") : "";
}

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
    const overlay = mountCaptionOverlay(document, fakeUiText);

    expect(host().parentNode).toBe(element(YOUTUBE_SELECTORS.player));
    expect(host().shadowRoot?.querySelector("style")?.textContent).toContain(":host");

    host().remove();
    await flushMutations();

    expect(host().parentNode).toBe(element(YOUTUBE_SELECTORS.player));

    overlay.destroy();

    expect(document.querySelector("lambe-captions")).toBeNull();
  });

  test("overlay_shows_active_lines_at_current_time", () => {
    const overlay = mountCaptionOverlay(document, fakeUiText);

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
    const overlay = mountCaptionOverlay(document, fakeUiText);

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

    const overlay = mountCaptionOverlay(document, fakeUiText);

    player.classList.remove(YOUTUBE_SELECTORS.autohideClass);
    await flushMutations();

    expect(controlsLift()).toBe("120px");
    expect(host().shadowRoot?.querySelector("style")?.textContent).toMatch(
      /:host\(\[data-controls="shown"\]\) \.captions \{\s*--lambe-caption-clearance: max\([^;]*var\(--lambe-controls-lift, 0px\)/,
    );

    overlay.destroy();
  });

  test("overlay_is_hidden_while_an_ad_shows", async () => {
    const overlay = mountCaptionOverlay(document, fakeUiText);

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
    const overlay = mountCaptionOverlay(document, fakeUiText);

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
    const overlay = mountCaptionOverlay(document, fakeUiText);

    video().currentTime = 1;
    overlay.update(LINES);
    overlay.clear();

    expect(shownText()).toEqual([]);

    video().dispatchEvent(new Event("seeked"));

    expect(shownText()).toEqual([]);

    overlay.destroy();
  });

  test("translating_shows_only_while_the_current_line_is_being_translated", () => {
    const overlay = mountCaptionOverlay(document, fakeUiText);
    const statusAt = (seconds: number): string => {
      video().currentTime = seconds;
      video().dispatchEvent(new Event("seeked"));

      return host().shadowRoot?.querySelector(".status")?.textContent ?? "";
    };

    overlay.follow({ kind: "translating" });
    overlay.update(LINES);

    expect([1, 3, 5].map(statusAt)).toEqual(["", "<youtube.translating>", ""]);

    overlay.follow({
      kind: "error",
      error: providerError("PROVIDER_UNREACHABLE", "Ollama is not running."),
    });

    expect(statusAt(3)).toBe("");
    expect(shownText()).toEqual(["Slowly."]);

    overlay.destroy();
  });

  test("a_caption_wider_than_the_player_shrinks_until_it_fits", () => {
    const overlay = mountCaptionOverlay(document, fakeUiText);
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
    const overlay = mountCaptionOverlay(document, fakeUiText);
    const panel = document.createElement(CAPTION_PANEL_TAG);

    placeAt(player, 0, 544);
    placeAt(panel, 380, 100);
    player.append(panel);
    await flushMutations();

    expect(host().getAttribute("data-controls")).toBe("shown");
    expect(controlsLift()).toBe("164px");

    overlay.destroy();
  });
});
