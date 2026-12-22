import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { renderIconSvg } from "./brand/icon-svg";
import { takeScreenshot } from "./brand/screenshot";

const SVG_PATH = resolve(import.meta.dir, "../../../assets/lambe-icon.svg");
const PNG_DIR = resolve(import.meta.dir, "../public/icon");
const MASTER_SIZE = 1024;
const SIZES = [16, 32, 48, 128];

const page = (icon: string): string => `<!doctype html>
<style>
  body { margin: 0; }
  svg { display: block; width: ${MASTER_SIZE}px; height: ${MASTER_SIZE}px; }
</style>
${icon}`;

const icon = await renderIconSvg();
const workDir = await mkdtemp(join(tmpdir(), "lambe-icons-"));
const masterPath = join(workDir, "master.png");

await Bun.write(SVG_PATH, icon);
await takeScreenshot({
  html: page(icon),
  width: MASTER_SIZE,
  height: MASTER_SIZE,
  output: masterPath,
});

const master = await Bun.file(masterPath).arrayBuffer();

for (const size of SIZES) {
  const png = await new Bun.Image(master).resize(size, size).png().bytes();

  await Bun.write(join(PNG_DIR, `${size}.png`), png);
}

await rm(workDir, { recursive: true, force: true });
process.stdout.write(`Icons written to ${SVG_PATH} and ${PNG_DIR}.\n`);
