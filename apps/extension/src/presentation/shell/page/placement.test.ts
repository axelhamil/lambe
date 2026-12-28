import { afterEach, describe, expect, test } from "bun:test";
import { floatPlace, viewport } from "./placement";

const box = { width: 200, height: 300 };
const view = { width: 800, height: 600 };

afterEach(() => {
  Reflect.deleteProperty(document, "scrollingElement");
  Reflect.deleteProperty(document.documentElement, "clientHeight");
  Reflect.deleteProperty(document.documentElement, "clientWidth");
});

describe("menu and note placement", () => {
  test("opens_towards_the_page_from_either_edge", () => {
    expect(floatPlace({ left: 757, right: 793, top: 100 }, box, view)).toEqual({
      left: 549,
      top: 100,
      origin: "right",
    });
    expect(floatPlace({ left: 7, right: 43, top: 100 }, box, view)).toEqual({
      left: 51,
      top: 100,
      origin: "left",
    });
  });

  test("stays_inside_a_window_too_small_for_it", () => {
    const small = { width: 220, height: 320 };

    expect(floatPlace({ left: 177, right: 213, top: 280 }, box, small)).toMatchObject({
      left: 8,
      top: 12,
    });
  });

  test("measures_the_window_when_a_page_without_doctype_has_no_scrolling_element", () => {
    Object.defineProperty(document, "scrollingElement", { configurable: true, value: null });
    Object.defineProperty(document.documentElement, "clientHeight", {
      configurable: true,
      value: 5016,
    });
    Object.defineProperty(document.documentElement, "clientWidth", {
      configurable: true,
      value: 3000,
    });

    expect(viewport()).toEqual({ width: window.innerWidth, height: window.innerHeight });
  });
});
