import { describe, expect, test } from "bun:test";
import { channelLabel, matchingChannels } from "./channel-list-model";

const CHANNELS = [
  { id: "UCAAAAAAAAAAAAAAAAAAAAAA", name: "Đặng Thị Ngọc Hân" },
  { id: "UCBBBBBBBBBBBBBBBBBBBBBB", name: "Élise dans l'espace" },
  { id: "UCCCCCCCCCCCCCCCCCCCCCCC", name: "" },
];

describe("channel list", () => {
  test("search_ignores_case_and_accents", () => {
    const found = matchingChannels(CHANNELS, " elise ");

    expect(found.map(channelLabel)).toEqual(["Élise dans l'espace"]);
  });

  test("a_channel_without_a_name_is_shown_and_found_by_its_id", () => {
    const found = matchingChannels(CHANNELS, "ucccc");

    expect(found.map(channelLabel)).toEqual(["UCCCCCCCCCCCCCCCCCCCCCCC"]);
  });
});
