import { resolve } from "node:path";
import { readPalette } from "./palette";

const GLYPH_SOURCE = resolve(import.meta.dir, "../../../../assets/tengwa-lambe.svg");

export async function renderIconSvg(): Promise<string> {
  const { plate, glyph } = await readPalette();
  const path = /\sd="([^"]+)"/.exec(await Bun.file(GLYPH_SOURCE).text())?.[1];

  if (path === undefined) throw new Error(`No path in ${GLYPH_SOURCE}.`);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
  <rect width="128" height="128" rx="28" fill="${plate.light}"/>
  <path fill="${glyph.light}" transform="translate(64 64) scale(3.3) translate(-16.71 -30.57)" d="${path}"/>
</svg>
`;
}
