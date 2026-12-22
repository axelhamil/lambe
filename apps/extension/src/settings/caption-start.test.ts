import { describe, expect, test } from "bun:test";
import { ChannelId } from "@lambe/translation/domain/caption/value-objects/channel-id.vo";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { autostartRuleOf, DEFAULT_CAPTION_START, withChannel } from "./caption-start";

const ID = ChannelId.create("UCAuUUnT6oDeKwE6v1NGQxug").getValue();

describe("caption start", () => {
  test("a_renamed_channel_stays_one_entry", () => {
    const first = withChannel(DEFAULT_CAPTION_START, { id: ID, name: "TED" });
    const renamed = withChannel(first, { id: ID, name: "TED Talks" });

    expect(renamed.channels).toEqual([{ id: ID.value, name: "TED Talks" }]);
  });

  test("without_consent_there_is_no_rule", () => {
    const captionStart = { always: true, channels: [] };
    const target = LanguageCode.create("fr").getValue();

    expect(autostartRuleOf({ captionStart }, target).isNone()).toBe(true);
    expect(autostartRuleOf({ captionStart, consentAt: 1 }, target).isSome()).toBe(true);
  });
});
