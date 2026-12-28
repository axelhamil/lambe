import { afterEach, beforeEach, describe, expect, jest, test } from "bun:test";
import { HOLD_MS, type PassageHold, type Point, watchPassageHold } from "./passage-hold";

let holds: Point[] = [];

let stop = new AbortController();

let hold: PassageHold;

const press = (type: "keydown" | "keyup", key: string, on: Element = document.body): void => {
  on.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, composed: true }));
};

const pointAt = (x: number, y: number): void => {
  window.dispatchEvent(new MouseEvent("pointermove", { clientX: x, clientY: y }));
};

beforeEach(() => {
  jest.useFakeTimers();
  holds = [];
  stop = new AbortController();
  hold = watchPassageHold((point) => holds.push(point), stop.signal);
  hold.follow("control");
  pointAt(40, 60);
});

afterEach(() => {
  stop.abort();
  jest.useRealTimers();
  document.body.replaceChildren();
});

describe("holding a key over a passage", () => {
  test("one_hold_asks_once_for_the_passage_under_the_pointer", () => {
    press("keydown", "Control");
    jest.advanceTimersByTime(HOLD_MS);
    press("keydown", "Control");
    jest.advanceTimersByTime(HOLD_MS * 3);

    expect(holds).toEqual([{ x: 40, y: 60 }]);
  });

  test("a_short_press_does_nothing", () => {
    press("keydown", "Control");
    jest.advanceTimersByTime(HOLD_MS - 1);
    press("keyup", "Control");
    jest.advanceTimersByTime(HOLD_MS);

    expect(holds).toEqual([]);
  });

  test("a_shortcut_or_a_zoom_that_starts_with_the_key_does_nothing", () => {
    press("keydown", "Control");
    press("keydown", "c");
    jest.advanceTimersByTime(HOLD_MS);
    press("keyup", "Control");
    press("keydown", "Control");
    window.dispatchEvent(new Event("wheel"));
    jest.advanceTimersByTime(HOLD_MS);

    expect(holds).toEqual([]);
  });

  test("a_field_being_typed_in_keeps_its_keys", () => {
    const field = document.createElement("textarea");

    document.body.append(field);
    press("keydown", "Control", field);
    jest.advanceTimersByTime(HOLD_MS);

    expect(holds).toEqual([]);
  });

  test("another_key_or_the_option_turned_off_does_nothing", () => {
    press("keydown", "Shift");
    jest.advanceTimersByTime(HOLD_MS);
    press("keyup", "Shift");
    hold.follow("off");
    press("keydown", "Control");
    jest.advanceTimersByTime(HOLD_MS);

    expect(holds).toEqual([]);
  });
});
