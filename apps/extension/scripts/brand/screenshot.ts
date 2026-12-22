import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BROWSER = process.env.BRAVE_PATH ?? "brave";
const TIMEOUT_MS = 30_000;

export interface Screenshot {
  html: string;
  width: number;
  height: number;
  output: string;
}

export async function takeScreenshot(shot: Screenshot): Promise<void> {
  const workDir = await mkdtemp(join(tmpdir(), "lambe-brand-"));
  const htmlPath = join(workDir, "page.html");

  await writeFile(htmlPath, shot.html);

  const browser = Bun.spawnSync(
    [
      BROWSER,
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      "--default-background-color=00000000",
      `--user-data-dir=${join(workDir, "profile")}`,
      `--window-size=${shot.width},${shot.height}`,
      `--screenshot=${shot.output}`,
      `file://${htmlPath}`,
    ],
    { stdout: "inherit", stderr: "inherit", timeout: TIMEOUT_MS },
  );

  await rm(workDir, { recursive: true, force: true });

  if (browser.exitCode === 0) return;

  throw new Error(
    `${BROWSER} took no screenshot (exit code ${browser.exitCode}). Set BRAVE_PATH to a Chromium binary.`,
  );
}
