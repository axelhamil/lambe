import { describe, expect, test } from "bun:test";
import { DEFAULT_CAPTION_START, withChannel } from "./caption-start";

const ID = "UCAuUUnT6oDeKwE6v1NGQxug";

describe("caption start", () => {
  test("a_renamed_channel_stays_one_entry", () => {
    const first = withChannel(DEFAULT_CAPTION_START, { id: ID, name: "TED" });
    const renamed = withChannel(first, { id: ID, name: "TED Talks" });

    expect(renamed.channels).toEqual([{ id: ID, name: "TED Talks" }]);
  });
});
