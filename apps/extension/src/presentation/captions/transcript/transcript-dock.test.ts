import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { playerStage } from "../player/player-stage";
import { dotCover } from "./dot-cover";
import { berthFor } from "./transcript-dock";

interface Frame {
  left: number;
  top: number;
  width: number;
  height: number;
}

function place(selector: string, frame: Frame): Element {
  const element = document.querySelector(selector);

  if (element === null) throw new Error(`no ${selector}`);

  element.getBoundingClientRect = () =>
    new DOMRect(frame.left, frame.top, frame.width, frame.height);

  return element;
}

const dockWith = (player: Frame, column: Frame, below: Frame): string | undefined => {
  place("#secondary-inner", column);
  place("#below", below);

  place("#movie_player", player);

  const stage = playerStage(document);

  return stage && berthFor(document, stage)?.dock;
};

const NOWHERE = { left: 0, top: 0, width: 0, height: 0 };

beforeEach(() => {
  document.body.innerHTML = `<ytd-watch-flexy><div id="movie_player" class="html5-video-player"></div><div id="below"></div>
    <div id="secondary-inner"></div></ytd-watch-flexy>`;
});

afterEach(() => {
  document.body.replaceChildren();
});

describe("transcript dock", () => {
  test("the_transcript_goes_where_the_video_leaves_room", () => {
    const column = { left: 1010, top: 80, width: 400, height: 900 };
    const beside = dockWith({ left: 20, top: 80, width: 980, height: 550 }, column, NOWHERE);
    const theater = dockWith(
      { left: 0, top: 56, width: 1440, height: 700 },
      { ...column, top: 780 },
      { left: 20, top: 780, width: 980, height: 400 },
    );
    const narrow = dockWith({ left: 0, top: 56, width: 768, height: 432 }, NOWHERE, {
      left: 0,
      top: 490,
      width: 768,
      height: 400,
    });
    const left = dockWith({ left: 900, top: 600, width: 400, height: 225 }, NOWHERE, NOWHERE);

    expect([beside, theater, narrow, left]).toEqual(["column", "over", "below", undefined]);
  });

  test("the_transcript_makes_room_for_the_page_dot_on_its_right_edge", () => {
    const dot = document.createElement("lambe-dot");
    const circle = document.createElement("div");
    const panel = document.createElement("div");

    circle.className = "dot";
    Object.defineProperty(circle, "offsetWidth", { value: 40 });
    dot.attachShadow({ mode: "open" }).append(circle);
    document.body.append(dot);
    place("#secondary-inner", { left: 1010, top: 80, width: 400, height: 900 }).append(panel);

    Object.defineProperty(circle, "offsetLeft", { value: 1392, configurable: true });

    expect(dotCover(panel)).toBe(22);

    Object.defineProperty(circle, "offsetLeft", { value: 8, configurable: true });

    expect(dotCover(panel)).toBe(0);
  });
});
