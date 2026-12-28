import { afterEach, describe, expect, test } from "bun:test";
import { defaultSettings } from "@lambe/settings/domain/settings";
import { SETTINGS_KEY } from "@lambe/settings/infrastructure/chrome/settings-store";
import { act } from "react";
import { renderWithSettings } from "../../../composition/options/testing/render";
import { StartChannelsGroup } from "./caption-start-groups";

const CHANNELS = ["Ada", "Bo", "Cy"].map((name, index) => ({
  id: `UC${String(index).padStart(22, "A")}`,
  name,
}));

let cleanup = async (): Promise<void> => {};

afterEach(() => cleanup());

describe("start channels", () => {
  test("removing_a_channel_keeps_the_others_and_moves_the_focus_to_the_next", async () => {
    const rendered = await renderWithSettings(<StartChannelsGroup />, {
      [SETTINGS_KEY]: {
        ...defaultSettings("en"),
        captionStart: { always: false, channels: CHANNELS },
      },
    });
    cleanup = rendered.unmount;

    await act(async () => {
      rendered.container.querySelectorAll<HTMLElement>("li button")[1]?.click();
    });

    const { captionStart } = (await rendered.store.load()).settings;

    expect(captionStart.channels.map(({ name }) => name)).toEqual(["Ada", "Cy"]);
    expect(document.activeElement?.closest("li")?.textContent).toBe("Cy");
  });
});
