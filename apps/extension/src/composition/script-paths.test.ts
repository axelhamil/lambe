import { expect, test } from "bun:test";
import {
  PAGE_SCRIPT,
  PANELS_SCRIPT,
  YOUTUBE_CSS,
  YOUTUBE_MAIN_SCRIPT,
  YOUTUBE_SCRIPT,
} from "@lambe/access/domain/extension-scripts";
import type { ScriptPublicPath } from "wxt/utils/inject-script";

test("script_paths_exist_in_the_wxt_public_path_type", () => {
  const scripts = [
    PAGE_SCRIPT,
    YOUTUBE_SCRIPT,
    YOUTUBE_MAIN_SCRIPT,
    PANELS_SCRIPT,
  ] satisfies ScriptPublicPath[];

  expect(scripts).toEqual([
    "/content-scripts/content.js",
    "/content-scripts/youtube.js",
    "/content-scripts/youtube-timedtext.js",
    "/panels.js",
  ]);
  expect(YOUTUBE_CSS).toBe("/content-scripts/youtube.css");
});
