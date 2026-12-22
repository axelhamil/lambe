import { afterEach, beforeEach, describe, expect, test } from "bun:test";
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

  return berthFor(document, place("#movie_player", player))?.dock;
};

const NOWHERE = { left: 0, top: 0, width: 0, height: 0 };

beforeEach(() => {
  document.body.innerHTML = `<ytd-watch-flexy><div id="movie_player"></div><div id="below"></div>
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
});
