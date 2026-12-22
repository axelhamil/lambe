import { resolve } from "node:path";
import { renderIconSvg } from "./brand/icon-svg";
import { readPaletteCss } from "./brand/palette";
import { takeScreenshot } from "./brand/screenshot";

const OUTPUT_PATH = resolve(import.meta.dir, "../../../docs/store/assets/promo-440x280.png");
const WIDTH = 440;
const HEIGHT = 280;

const page = (icon: string, palette: string): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<style>
  ${palette}
  :root {
    color-scheme: dark;
    --night: color-mix(in srgb, var(--lambe-glyph) 45%, black);
    --ink: color-mix(in srgb, var(--lambe-plate) 30%, white);
    --muted: color-mix(in srgb, var(--lambe-plate) 72%, var(--night));
  }
  * { margin: 0; box-sizing: border-box; }
  html, body { width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; }
  body {
    display: flex; align-items: center; gap: 28px; padding: 0 36px;
    background: linear-gradient(135deg, color-mix(in srgb, var(--lambe-lit) 24%, var(--lambe-glyph)) 0%, var(--night) 72%);
    color: var(--ink); font-family: "Inter", "Noto Sans", "DejaVu Sans", sans-serif;
  }
  svg { width: 128px; height: 128px; flex: none; filter: drop-shadow(0 0 1px color-mix(in srgb, var(--lambe-lit) 60%, transparent)) drop-shadow(0 12px 24px rgb(0 0 0 / 0.5)); }
  h1 { font-size: 46px; font-weight: 700; letter-spacing: -0.5px; line-height: 1; }
  p { margin-top: 12px; font-size: 17px; line-height: 1.35; color: var(--muted); }
  strong { color: var(--lambe-lit); font-weight: 600; }
</style>
</head>
<body>
${icon}
<div>
  <h1>Lambë</h1>
  <p>Translate pages and YouTube captions in place with <strong>your own model</strong>.</p>
</div>
</body>
</html>`;

await takeScreenshot({
  html: page(await renderIconSvg(), await readPaletteCss()),
  width: WIDTH,
  height: HEIGHT,
  output: OUTPUT_PATH,
});
process.stdout.write(`Promo tile written to ${OUTPUT_PATH}.\n`);
