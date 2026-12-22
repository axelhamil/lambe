import { describe, expect, test } from "bun:test";
import { resolve } from "node:path";
import { inflateSync } from "node:zlib";
import { renderIconSvg } from "./brand/icon-svg";
import { readPalette } from "./brand/palette";

const ROOT = resolve(import.meta.dir, "../../..");
const ICON_SIZES = [16, 32, 48, 128];
const READMES = ["README.md", "README.fr.md"];
const CHANNEL_TOLERANCE = 4;

function channels(hex: string): number[] {
  return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
}

async function averageColor(path: string): Promise<number[]> {
  const source = await Bun.file(path).arrayBuffer();
  const pixel = Buffer.from(await new Bun.Image(source).resize(1, 1).png().bytes());
  const start = pixel.indexOf("IDAT");
  const length = pixel.readUInt32BE(start - 4);

  return [...inflateSync(pixel.subarray(start + 4, start + 4 + length)).subarray(1, 4)];
}

function distanceToBlend(color: number[], from: number[], to: number[]): number {
  const [red = 0] = color;
  const [fromRed = 0] = from;
  const [toRed = 0] = to;
  const share = (red - fromRed) / (toRed - fromRed);
  const gaps = color.map((value, index) => {
    const start = from[index] ?? 0;
    const end = to[index] ?? 0;

    return Math.abs(value - (start + share * (end - start)));
  });

  return Math.max(...gaps);
}

describe("brand assets", () => {
  test("the_icon_source_matches_the_palette_and_the_glyph", async () => {
    const committed = await Bun.file(resolve(ROOT, "assets/lambe-icon.svg")).text();

    expect(committed).toBe(await renderIconSvg());
  });

  test("every_icon_png_blends_only_the_plate_and_the_glyph", async () => {
    const { plate, glyph } = await readPalette();

    for (const size of ICON_SIZES) {
      const average = await averageColor(resolve(ROOT, `apps/extension/public/icon/${size}.png`));
      const gap = distanceToBlend(average, channels(plate.light), channels(glyph.light));

      expect(gap).toBeLessThanOrEqual(CHANNEL_TOLERANCE);
    }
  });

  test("readme_badges_use_only_palette_colors", async () => {
    const { lit, plate } = await readPalette();
    const allowed = [lit.light, plate.light];

    for (const readme of READMES) {
      const markdown = await Bun.file(resolve(ROOT, readme)).text();
      const badges = markdown.matchAll(/img\.shields\.io[^"]*?(?:-|[?&]color=)([0-9A-F]{6})\b/gi);
      const colors = new Set([...badges].map((badge) => `#${(badge[1] ?? "").toLowerCase()}`));

      expect([...colors].sort()).toEqual(allowed.sort());
    }
  });
});
