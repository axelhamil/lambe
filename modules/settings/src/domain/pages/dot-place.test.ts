import { expect, test } from "bun:test";
import { defaultSettings, settingsSchema } from "../settings";

test("settings_saved_before_the_dot_could_move_still_load", () => {
  const { dotPlace, ...before } = defaultSettings("en");

  expect(settingsSchema.parse(before).dotPlace).toEqual(dotPlace);
});
