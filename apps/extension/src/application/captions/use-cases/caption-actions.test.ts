import { describe, expect, mock, test } from "bun:test";
import { Option } from "@lambe/kernel/option";
import { defaultSettings } from "@lambe/settings/domain/settings";
import type { PlayerCaptions } from "../ports/player-captions";
import { CaptionStartChoice } from "../sessions/caption-start-choice";
import { ChooseCaptionStartUseCase } from "./choose-caption-start.use-case";
import { TogglePlayerCaptionsUseCase } from "./toggle-player-captions.use-case";

function watching({ isSaved = true, always = true } = {}) {
  let isShown = false;
  const startNow = mock(() => {});
  const warmUp = mock(() => {});
  const switches: boolean[] = [];
  const captions: PlayerCaptions = {
    isShown: () => isShown,
    channel: () => Option.none(),
    warmUp,
    toggle: async () => {
      isShown = !isShown;
    },
    retry: () => false,
    changeTarget: () => {},
    followStart: () => {},
    startNow,
  };
  const settings = { ...defaultSettings("en"), captionStart: { always, channels: [] } };
  const chooseStart = new ChooseCaptionStartUseCase({
    captions,
    choice: new CaptionStartChoice(captions, {
      showStart: (view) => void switches.push(view.always),
    }),
    settings: { load: async () => ({ settings, problem: Option.none() }) },
    save: async () => isSaved,
  });

  return {
    chooseStart,
    toggle: new TogglePlayerCaptionsUseCase(captions),
    startNow,
    switches,
    warmUp,
  };
}

describe("caption actions", () => {
  test("starting_on_every_video_starts_the_open_one_too", async () => {
    const player = watching();

    await player.chooseStart.execute({ scope: "always", on: true });

    expect(player.startNow).toHaveBeenCalledTimes(1);
    expect(player.switches).toEqual([true]);
  });

  test("a_choice_that_was_not_saved_starts_nothing_and_shows_the_saved_one", async () => {
    const player = watching({ isSaved: false, always: false });

    await player.chooseStart.execute({ scope: "always", on: true });

    expect(player.startNow).not.toHaveBeenCalled();
    expect(player.switches).toEqual([false]);
  });

  test("the_model_is_warmed_up_only_when_the_captions_get_translated", async () => {
    const player = watching();

    await player.toggle.execute();
    await player.toggle.execute();

    expect(player.warmUp).toHaveBeenCalledTimes(1);
  });
});
