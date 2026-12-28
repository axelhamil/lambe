import { expect, test } from "bun:test";
import { defaultSettings } from "./settings";
import { settingsChangeSchema, withChange } from "./settings-change";

test("captions_put_back_lose_their_place_and_keep_their_style", () => {
  const settings = defaultSettings("en");
  const moved = withChange(settings, { kind: "caption-place", place: { x: 0.5, y: 0.2 } });
  const large = withChange(moved, { kind: "caption-style", style: { size: "large" } });
  const sent = JSON.stringify({ kind: "caption-place", place: undefined });
  const back = withChange(large, settingsChangeSchema.parse(JSON.parse(sent)));

  expect(large.captionStyle.place).toEqual({ x: 0.5, y: 0.2 });
  expect(back.captionStyle).toEqual({ ...settings.captionStyle, size: "large" });
});
