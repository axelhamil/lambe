import { afterEach, describe, expect, test } from "bun:test";
import { defaultSettings, type Settings } from "@lambe/settings/domain/settings";
import { SETTINGS_KEY } from "@lambe/settings/infrastructure/chrome/settings-store";
import { act, type ReactNode } from "react";
import { CaptionStyleGroup } from "../../presentation/captions/options/caption-style-group";
import { ProviderSection } from "../../presentation/providers/provider-section";
import { CacheSection } from "../../presentation/settings/cache/cache-section";
import { ShortcutSection } from "../../presentation/settings/pages/shortcut-section";
import { PrivacySection } from "../../presentation/settings/privacy/privacy-section";
import { SettingsProblem } from "../../presentation/settings/settings-problem";
import { PromptSection } from "../../presentation/settings/text/prompt-section";
import { TranslationSection } from "../../presentation/settings/text/translation-section";
import { t } from "../../presentation/shell/i18n/t";
import { buttonNamed, renderWithSettings } from "./testing/render";

const extensionApis = { ...chrome };

let cleanup = async (): Promise<void> => {};

afterEach(async () => {
  await cleanup();
  Reflect.deleteProperty(chrome, "storage");
  Reflect.deleteProperty(chrome, "commands");
  Reflect.deleteProperty(chrome, "permissions");
  Object.assign(chrome, extensionApis);
});

const open = async (ui: ReactNode, settings: Partial<Settings> = {}) => {
  Object.assign(chrome, {
    commands: { getAll: async () => [] },
    permissions: { contains: async () => true, request: async () => true },
  });
  const rendered = await renderWithSettings(ui, {
    [SETTINGS_KEY]: { ...defaultSettings("en"), ...settings },
  });
  cleanup = rendered.unmount;

  return {
    ...rendered,
    saved: async (): Promise<Settings> => (await rendered.store.load()).settings,
  };
};

const find = (selector: string): HTMLElement => {
  const found = document.querySelector(selector);

  if (!(found instanceof HTMLElement)) throw new Error(`Nothing matches ${selector}.`);

  return found;
};

const click = (target: HTMLElement | undefined): Promise<void> =>
  act(async () => {
    if (target === undefined) throw new Error("Nothing to click.");

    target.click();
    await new Promise((resolve) => setTimeout(resolve, 10));
  });

const press = (target: HTMLElement, key: string): Promise<void> =>
  act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 10));
  });

const optionNamed = (label: string): HTMLElement => {
  const found = [...document.querySelectorAll<HTMLElement>("[role=option]")].find(
    ({ textContent }) => textContent?.startsWith(label),
  );

  if (found === undefined) throw new Error(`No option ${label}.`);

  return found;
};

const choose = async (id: string, label: string): Promise<void> => {
  await press(find(id), "Enter");
  await press(optionNamed(label), "Enter");
};

const confirm = async (container: HTMLElement, label: string): Promise<void> => {
  await click(buttonNamed(container, label));
  await click(buttonNamed(find("[role=alertdialog]"), label));
};

const write = (field: HTMLElement, text: string): Promise<void> =>
  act(async () => {
    const prototype = Object.getPrototypeOf(field);

    Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });

describe("choices made in the settings", () => {
  test("the_language_picked_in_the_list_is_kept", async () => {
    const { saved } = await open(<TranslationSection />);

    await click(find("#target-language"));
    await click(optionNamed("Italian"));

    expect((await saved()).target).toBe("it");
  });

  test("the_bilingual_view_is_kept_when_turned_on_then_off", async () => {
    const { saved } = await open(<TranslationSection />);

    await click(find("#bilingual-view"));
    const on = (await saved()).pageView;
    await click(find("#bilingual-view"));

    expect({ on, off: (await saved()).pageView }).toEqual({ on: "bilingual", off: "translation" });
  });

  test("the_key_for_one_paragraph_is_kept", async () => {
    const { saved } = await open(<ShortcutSection />);

    await choose("#passage-key", t("options.shortcut.passageKey.shift"));

    expect((await saved()).passageKey).toBe("shift");
  });

  test("the_size_and_the_background_of_the_captions_are_kept_together", async () => {
    const { saved } = await open(<CaptionStyleGroup />);

    await choose("#caption-size", t("youtube.size.largest"));
    await choose("#caption-background", t("youtube.background.none"));

    expect((await saved()).captionStyle).toMatchObject({ size: "largest", background: "none" });
  });

  test("guidelines_are_kept_once_saved_and_leave_with_the_reset", async () => {
    const { container, saved } = await open(<PromptSection />);

    await write(find("textarea"), "Keep a formal tone.");
    await click(buttonNamed(container, t("options.prompt.save")));
    const custom = (await saved()).prompt;
    await click(buttonNamed(container, t("options.prompt.reset")));

    expect({ custom, reset: (await saved()).prompt }).toEqual({
      custom: "Keep a formal tone.",
      reset: defaultSettings("en").prompt,
    });
  });

  test("the_address_and_the_model_are_kept_only_once_saved", async () => {
    const { container, saved } = await open(<ProviderSection />, {
      provider: { ...defaultSettings("en").provider, model: "gemma3:4b" },
    });

    await write(find("#provider-base-url"), "http://localhost:8080");
    const before = (await saved()).provider.baseUrl;
    await click(buttonNamed(container, t("options.provider.save")));

    expect(before).toBe(defaultSettings("en").provider.baseUrl);
    expect((await saved()).provider).toMatchObject({
      baseUrl: "http://localhost:8080",
      model: "gemma3:4b",
    });
  });

  test("the_consent_is_withdrawn_after_a_confirmation", async () => {
    const { container, saved } = await open(<PrivacySection />, { consentAt: 1 });

    await confirm(container, t("options.privacy.withdraw"));

    expect((await saved()).consentAt).toBeUndefined();
  });

  test("the_cache_is_emptied_after_a_confirmation_and_shows_it", async () => {
    let cached = ["tc:one", "tc:two"];

    Object.assign(chrome, {
      storage: {
        local: {
          getKeys: async () => [...cached, SETTINGS_KEY],
          getBytesInUse: async () => 2048,
          remove: async (keys: string[]) => {
            cached = cached.filter((key) => !keys.includes(key));
          },
        },
      },
    });
    const { container } = await open(<CacheSection />);
    const shown = () => find("data").textContent;
    const before = shown();

    await confirm(container, t("options.cache.clear"));

    expect({ before, after: shown(), cached }).toEqual({ before: "2", after: "0", cached: [] });
  });

  test("settings_that_cannot_be_read_are_replaced_only_when_asked", async () => {
    const { container, storage } = await open(<SettingsProblem />, { target: "" });
    const untouched = storage.writes.length;

    await click(buttonNamed(container, t("options.shell.resetDefaults")));

    expect(untouched).toBe(0);
    expect(storage.stored(SETTINGS_KEY)).toEqual(defaultSettings("en"));
    expect(container.textContent).toBe("");
  });
});
