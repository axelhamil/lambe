import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { YOUTUBE_SELECTORS } from "@lambe/captions/infrastructure/youtube/surface/youtube-selectors";
import {
  type CaptionPlace,
  DEFAULT_CAPTION_STYLE,
} from "@lambe/settings/domain/captions/caption-style";
import { mountCaptionOverlay } from "./caption-overlay";

const FIXTURE = readFileSync(
  new URL(
    "../../../../../../packages/translation/fixtures/youtube/watch-player.html",
    import.meta.url,
  ),
  "utf8",
);

const PLAYER = new DOMRect(100, 50, 1000, 500);

const CAPTION = new DOMRect(500, 480, 200, 60);

const SAVE_WAIT_MS = 400;

function element(selector: string): HTMLElement {
  const found = document.querySelector(selector);

  if (!(found instanceof HTMLElement)) throw new Error(`fixture lacks ${selector}`);

  return found;
}

function captionBox(): HTMLElement {
  const found = element("lambe-captions").shadowRoot?.querySelector(".captions");

  if (!(found instanceof HTMLElement)) throw new Error("no caption box");

  return found;
}

function shownPlace(): CaptionPlace {
  const { style } = captionBox();

  return {
    x: Number(style.getPropertyValue("--lambe-caption-x")),
    y: Number(style.getPropertyValue("--lambe-caption-y")),
  };
}

function pointer(type: string, clientX: number, clientY: number): void {
  captionBox().dispatchEvent(
    new PointerEvent(type, { bubbles: true, composed: true, clientX, clientY, pointerId: 1 }),
  );
}

function click(type: "click" | "dblclick"): void {
  captionBox().dispatchEvent(
    new MouseEvent(type, { bubbles: true, composed: true, cancelable: true, detail: 1 }),
  );
}

const mountMovable = (shown = CAPTION) => {
  const onMove = mock((_place: CaptionPlace | undefined) => {});
  const onPlayer = mock((_event: Event) => {});
  const overlay = mountCaptionOverlay(document, onMove);
  const player = element(YOUTUBE_SELECTORS.player);

  Object.defineProperty(element("lambe-captions"), "getBoundingClientRect", {
    value: () => PLAYER,
  });
  Object.defineProperty(captionBox(), "getBoundingClientRect", { value: () => shown });
  player.addEventListener("click", onPlayer);
  player.addEventListener("dblclick", onPlayer);

  return { overlay, onMove, onPlayer };
};

beforeEach(() => {
  document.body.innerHTML = new DOMParser().parseFromString(FIXTURE, "text/html").body.innerHTML;
});

afterEach(() => {
  document.body.replaceChildren();
});

describe("moving the captions", () => {
  test("a_drag_saves_the_place_as_a_share_of_the_player_and_plays_nothing", () => {
    const { overlay, onMove, onPlayer } = mountMovable();

    pointer("pointerdown", 600, 500);
    pointer("pointermove", 610, 500);
    pointer("pointermove", 400, 200);
    pointer("pointerup", 400, 200);
    click("click");

    expect(onMove.mock.calls).toEqual([[{ x: 0.3, y: 0.26 }]]);
    expect(shownPlace()).toEqual({ x: 0.3, y: 0.26 });
    expect(onPlayer).not.toHaveBeenCalled();

    overlay.destroy();
  });

  test("a_drag_past_the_player_stops_at_its_edge", () => {
    const { overlay, onMove } = mountMovable();

    pointer("pointerdown", 600, 500);
    pointer("pointermove", 610, 500);
    pointer("pointermove", 5000, 5000);
    pointer("pointerup", 5000, 5000);

    expect(onMove.mock.calls).toEqual([[{ x: 0.9, y: 1 }]]);

    overlay.destroy();
  });

  test("a_simple_click_reaches_the_video_and_moves_nothing", () => {
    const { overlay, onMove } = mountMovable();
    const onVideo = mock(() => {});

    element(YOUTUBE_SELECTORS.video).addEventListener("click", onVideo);
    pointer("pointerdown", 600, 500);
    pointer("pointermove", 601, 501);
    pointer("pointerup", 601, 501);
    click("click");

    expect(onVideo).toHaveBeenCalledTimes(1);
    expect(onMove).not.toHaveBeenCalled();

    overlay.destroy();
  });

  test("a_double_click_puts_them_back_without_fullscreen", () => {
    const { overlay, onMove, onPlayer } = mountMovable();
    const home = shownPlace();

    overlay.restyle({ ...DEFAULT_CAPTION_STYLE, place: { x: 0.2, y: 0.1 } });
    click("dblclick");

    expect(shownPlace()).toEqual(home);
    expect(onMove.mock.calls).toEqual([[undefined]]);
    expect(onPlayer).not.toHaveBeenCalled();

    overlay.destroy();
  });

  test("an_interrupted_drag_goes_back_to_the_saved_place", () => {
    const { overlay, onMove } = mountMovable();
    const place = { x: 0.2, y: 0.1 };

    overlay.restyle({ ...DEFAULT_CAPTION_STYLE, place: { x: 0.5, y: 0.5 } });
    pointer("pointerdown", 600, 500);
    pointer("pointermove", 610, 500);
    pointer("pointermove", 400, 200);
    overlay.restyle({ ...DEFAULT_CAPTION_STYLE, place });

    expect(shownPlace()).toEqual({ x: 0.3, y: 0.26 });

    pointer("lostpointercapture", 400, 200);

    expect(shownPlace()).toEqual(place);
    expect(onMove).not.toHaveBeenCalled();

    overlay.destroy();
  });

  test("a_draggable_player_does_not_take_the_drag_over", () => {
    const { overlay } = mountMovable();
    const player = element(YOUTUBE_SELECTORS.player);
    const nativeDrag = (): boolean =>
      player.dispatchEvent(new Event("dragstart", { bubbles: true, cancelable: true }));

    pointer("pointerdown", 600, 500);

    expect(nativeDrag()).toBe(false);

    pointer("pointerup", 600, 500);

    expect(nativeDrag()).toBe(true);

    overlay.destroy();
  });

  test("keyboard_steps_move_at_once_and_are_saved_together", async () => {
    const { overlay, onMove } = mountMovable();

    overlay.restyle({ ...DEFAULT_CAPTION_STYLE, place: { x: 0.5, y: 0.98 } });
    overlay.nudge("left");
    overlay.nudge("left");

    expect(shownPlace()).toEqual({ x: 0.46, y: 0.98 });
    expect(onMove).not.toHaveBeenCalled();

    await new Promise((resolve) => setTimeout(resolve, SAVE_WAIT_MS));

    expect(onMove.mock.calls).toEqual([[{ x: 0.46, y: 0.98 }]]);

    overlay.destroy();
  });

  test("a_step_up_starts_from_where_the_controls_pushed_them", () => {
    const { overlay } = mountMovable();

    overlay.restyle({ ...DEFAULT_CAPTION_STYLE, place: { x: 0.5, y: 1 } });
    overlay.nudge("up");

    expect(shownPlace()).toEqual({ x: 0.5, y: 0.96 });

    overlay.destroy();
  });

  test("a_step_down_starts_from_where_the_failure_notice_pushed_them", () => {
    const { overlay } = mountMovable(new DOMRect(500, 130, 200, 60));

    overlay.restyle({ ...DEFAULT_CAPTION_STYLE, place: { x: 0.5, y: 0.04 } });
    overlay.nudge("down");

    expect(shownPlace()).toEqual({ x: 0.5, y: 0.18 });

    overlay.destroy();
  });
});
