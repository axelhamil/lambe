import { describe, expect, test } from "bun:test";
import { groundOf } from "./page-ground";

describe("page ground", () => {
  test("tells_dark_from_light_in_every_color_format_the_browser_reports", () => {
    const dark = ["rgb(20, 23, 29)", "rgba(0, 0, 0, 0.8)", "oklch(0.21 0.03 264)", "lab(12 1 -3)"];
    const light = ["rgb(255, 255, 255)", "oklab(0.98 0 0)", "color(display-p3 0.9 0.9 0.92)"];

    expect(dark.map((color) => groundOf(color).dark)).toEqual([true, true, true, true]);
    expect(light.map((color) => groundOf(color).dark)).toEqual([false, false, false]);
  });
});
