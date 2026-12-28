import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SOURCES = fileURLToPath(new URL("../src/", import.meta.url));

const UI_FOLDERS = [
  "composition/options",
  "composition/panels",
  "presentation/access",
  "presentation/captions",
  "presentation/pages",
  "presentation/providers",
  "presentation/selection",
  "presentation/settings",
  "presentation/shell",
];

const LEFT_OUT = /\.test\.tsx?$|\/testing\/|\/shell\/ui\/components\//;

function sourcesOf(folder: string): string[] {
  const files = readdirSync(join(SOURCES, folder), { recursive: true, encoding: "utf8" })
    .map((name) => join(folder, name))
    .filter((file) => /\.tsx?$/.test(file) && !LEFT_OUT.test(file));

  if (files.length === 0) throw new Error(`No source to scan in ${folder}.`);

  return files;
}

export function uiLinesMatching(patterns: RegExp[]): string[] {
  return UI_FOLDERS.flatMap(sourcesOf).flatMap((file) =>
    readFileSync(join(SOURCES, file), "utf8")
      .split("\n")
      .filter((line) => patterns.some((pattern) => pattern.test(line)))
      .map((line) => `${file}: ${line.trim()}`),
  );
}
