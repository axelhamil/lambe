import { afterEach, describe, expect, mock, test } from "bun:test";
import type { DotPlace } from "@lambe/settings/domain/pages/dot-place";
import { fakeUiText } from "../../shell/i18n/testing/fake-ui-text";
import { mountDot } from "./dot-view";

const RIGHT_EDGE = window.innerWidth - 20;

function setup() {
  const host = document.createElement("div");

  document.body.append(host);

  const root = host.attachShadow({ mode: "open" });
  const handlers = {
    onReach: mock(() => {}),
    onSingle: mock(() => {}),
    onDouble: mock(() => {}),
    onMenu: mock(() => {}),
    onMove: mock(() => {}),
    onPlace: mock((_place: DotPlace) => {}),
  };
  const dot = mountDot(root, handlers, fakeUiText, () => ({ color: "white", dark: false }));
  const button = root.querySelector("button");

  if (button === null) throw new Error("The dot did not mount a button.");

  dot.show(true);
  dot.place({ side: "right", height: 0.5 });

  const place = (): DotPlace => ({
    side: button.getAttribute("data-side") === "left" ? "left" : "right",
    height: Number(button.style.getPropertyValue("--lambe-dot-height")),
  });

  return { root, handlers, dot, button, place };
}

function pointer(
  target: HTMLElement,
  type: string,
  clientX: number,
  clientY: number,
  pointerType = "mouse",
): void {
  target.dispatchEvent(
    new PointerEvent(type, { bubbles: true, clientX, clientY, pointerId: 1, pointerType }),
  );
}

function drag(target: HTMLElement, from: [number, number], to: [number, number]): void {
  pointer(target, "pointerdown", ...from);
  pointer(target, "pointermove", ...to);
  pointer(target, "pointerup", ...to);
}

function key(target: HTMLElement, name: string): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true });

  target.dispatchEvent(event);

  return event;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

afterEach(() => {
  document.body.replaceChildren();
});

describe("dot view", () => {
  test("dragging_moves_the_dot_to_any_height_on_either_edge_and_reports_its_place_once", () => {
    const { button, handlers, place } = setup();
    const quarter = window.innerHeight / 4;

    drag(button, [RIGHT_EDGE, 400], [RIGHT_EDGE, 400 + quarter]);

    expect(place()).toEqual({ side: "right", height: 0.75 });

    drag(button, [RIGHT_EDGE, 400], [20, 400 - quarter]);

    expect(place()).toEqual({ side: "left", height: 0.5 });
    expect(handlers.onPlace.mock.calls).toEqual([
      [{ side: "right", height: 0.75 }],
      [{ side: "left", height: 0.5 }],
    ]);
    expect(handlers.onSingle).not.toHaveBeenCalled();
  });

  test("the_dot_never_leaves_the_window", () => {
    const { button, place } = setup();

    drag(button, [RIGHT_EDGE, 300], [RIGHT_EDGE, -5000]);

    expect(place().height).toBe(0);

    drag(button, [RIGHT_EDGE, 300], [RIGHT_EDGE, 9000]);

    expect(place().height).toBe(1);
  });

  test("a_small_move_is_a_click_and_a_finger_may_wander_further_than_a_mouse", () => {
    const { button, handlers, place } = setup();

    drag(button, [RIGHT_EDGE, 200], [RIGHT_EDGE, 203]);
    pointer(button, "pointerdown", RIGHT_EDGE, 200, "touch");
    pointer(button, "pointermove", RIGHT_EDGE, 208, "touch");
    pointer(button, "pointerup", RIGHT_EDGE, 208, "touch");

    expect(handlers.onSingle).toHaveBeenCalledTimes(1);
    expect(handlers.onDouble).toHaveBeenCalledTimes(1);
    expect(place().height).toBe(0.5);
    expect(handlers.onPlace).not.toHaveBeenCalled();
  });

  test("a_cancelled_drag_puts_the_dot_back", () => {
    const { button, handlers, place } = setup();

    pointer(button, "pointerdown", RIGHT_EDGE, 200);
    pointer(button, "pointermove", RIGHT_EDGE, 400);
    pointer(button, "pointercancel", RIGHT_EDGE, 400);
    pointer(button, "pointermove", RIGHT_EDGE, 450);
    pointer(button, "pointerup", RIGHT_EDGE, 450);

    expect(place()).toEqual({ side: "right", height: 0.5 });
    expect(handlers.onPlace).not.toHaveBeenCalled();
    expect(handlers.onSingle).not.toHaveBeenCalled();
  });

  test("arrow_keys_move_the_dot_and_save_its_last_place_only", async () => {
    const { dot, button, handlers, place } = setup();
    const step = 24 / window.innerHeight;

    const press = key(button, "ArrowDown");
    key(button, "ArrowDown");
    key(button, "ArrowLeft");
    dot.place({ side: "right", height: 0.1 });
    await wait(350);

    expect(press.defaultPrevented).toBe(true);
    expect(place().side).toBe("left");
    expect(place().height).toBeCloseTo(0.5 + 2 * step);
    expect(handlers.onPlace).toHaveBeenCalledTimes(1);
  });

  test("a_place_from_another_tab_waits_for_the_end_of_the_drag", () => {
    const { dot, button, place } = setup();

    pointer(button, "pointerdown", RIGHT_EDGE, 200);
    dot.place({ side: "left", height: 0.1 });
    const during = place();
    pointer(button, "pointerup", RIGHT_EDGE, 200);
    dot.place({ side: "left", height: 0.1 });

    expect(during).toEqual({ side: "right", height: 0.5 });
    expect(place()).toEqual({ side: "left", height: 0.1 });
  });

  test("a_long_press_opens_the_menu_without_clicking", () => {
    const { button, handlers } = setup();

    pointer(button, "pointerdown", RIGHT_EDGE, 200, "touch");
    button.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    pointer(button, "pointerup", RIGHT_EDGE, 200, "touch");

    expect(handlers.onMenu).toHaveBeenCalledTimes(1);
    expect(handlers.onSingle).not.toHaveBeenCalled();
  });

  test("keyboard_activation_toggles_exactly_once", () => {
    const { button, handlers } = setup();

    button.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));

    expect(handlers.onSingle).toHaveBeenCalledTimes(1);
  });

  test("mouse_press_keeps_page_focus_while_the_button_stays_keyboard_focusable", () => {
    const { root, button } = setup();
    const press = new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 });

    button.dispatchEvent(press);

    expect(press.defaultPrevented).toBe(true);

    button.focus();

    expect(root.activeElement).toBe(button);
  });

  test("two_clicks_in_a_row_reach_the_double_handler", async () => {
    const { button, handlers } = setup();
    const at: [number, number] = [RIGHT_EDGE, 200];

    drag(button, at, at);
    await wait(300);
    drag(button, at, at);
    drag(button, at, at);

    expect(handlers.onSingle).toHaveBeenCalledTimes(2);
    expect(handlers.onDouble).toHaveBeenCalledTimes(1);
  });

  test("the_name_carries_the_state_and_the_ring_the_progress", () => {
    const { dot, button } = setup();

    dot.render({ kind: "translating", progress: { done: 3, total: 12 } });

    expect(button.getAttribute("aria-label")).toBe("<dot.translating>");
    expect(button.getAttribute("data-status")).toBe("busy");
    expect(button.style.getPropertyValue("--lambe-dot-done")).toBe("25");
  });

  test("only_a_pointer_that_stays_or_the_focus_reaches_the_dot", async () => {
    const { button, handlers } = setup();

    button.dispatchEvent(new PointerEvent("pointerenter"));
    button.dispatchEvent(new PointerEvent("pointerleave"));
    await wait(150);
    const passing = handlers.onReach.mock.calls.length;
    button.dispatchEvent(new PointerEvent("pointerenter"));
    await wait(150);
    const staying = handlers.onReach.mock.calls.length;
    button.focus();

    expect([passing, staying, handlers.onReach.mock.calls.length]).toEqual([0, 1, 2]);
  });

  test("destroy_removes_listeners_and_nodes", () => {
    const { root, dot, button, handlers } = setup();

    dot.destroy();
    drag(button, [RIGHT_EDGE, 200], [RIGHT_EDGE, 200]);

    expect(root.childNodes.length).toBe(0);
    expect(handlers.onSingle).not.toHaveBeenCalled();
  });
});
