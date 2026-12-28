import { afterEach, describe, expect, test } from "bun:test";
import { defaultSettings } from "@lambe/settings/domain/settings";
import { SETTINGS_KEY } from "@lambe/settings/infrastructure/chrome/settings-store";
import { act } from "react";
import { renderWithSettings } from "../../../composition/options/testing/render";
import { useOptions } from "./options-context";

function TargetProbe() {
  const { loaded } = useOptions();

  return <output>{loaded.settings.target}</output>;
}

let cleanup = async (): Promise<void> => {};

afterEach(() => cleanup());

describe("useOptions", () => {
  test("reflects_changes_made_in_another_context", async () => {
    const rendered = await renderWithSettings(<TargetProbe />);
    cleanup = rendered.unmount;

    await act(async () => {
      rendered.storage.changeFromElsewhere({
        [SETTINGS_KEY]: { newValue: { ...defaultSettings("en"), target: "de" } },
      });
    });

    expect(rendered.container.querySelector("output")?.textContent).toBe("de");
  });
});
