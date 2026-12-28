import { afterEach, describe, expect, mock, test } from "bun:test";
import { defaultSettings } from "@lambe/settings/domain/settings";
import type { SiteRule } from "@lambe/settings/domain/sites/site-rule";
import { SETTINGS_KEY } from "@lambe/settings/infrastructure/chrome/settings-store";
import { act } from "react";
import { renderWithSettings } from "../../composition/options/testing/render";
import { t } from "../shell/i18n/t";
import { Toaster } from "../shell/ui/components/sonner";
import { SitesSection } from "./sites-section";

const extensionApis = { ...chrome };

let cleanup = async (): Promise<void> => {};

afterEach(async () => {
  await cleanup();
  Reflect.deleteProperty(chrome, "permissions");
  Reflect.deleteProperty(chrome, "commands");
  Object.assign(chrome, extensionApis);
});

const event = { addListener: () => {}, removeListener: () => {} };

async function hideEverywhere(sites: SiteRule[], shortcut: string): Promise<string> {
  Object.assign(chrome, {
    permissions: {
      getAll: async () => ({ origins: [] }),
      remove: mock(async () => true),
      onAdded: event,
      onRemoved: event,
    },
    commands: { getAll: async () => [{ name: "toggle-translation", shortcut }] },
  });
  const rendered = await renderWithSettings(
    <>
      <SitesSection />
      <Toaster />
    </>,
    { [SETTINGS_KEY]: { ...defaultSettings("en"), bubbleEverywhere: true, sites } },
  );
  cleanup = rendered.unmount;

  await act(async () => {
    rendered.container.querySelector<HTMLElement>("#dot-everywhere")?.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

  return document.querySelector("[data-sonner-toast]")?.textContent ?? "";
}

const site = (hideBubble: boolean): SiteRule => ({
  origin: "https://example.org",
  autoTranslate: true,
  hideBubble,
});

describe("sites section", () => {
  test("hiding_the_dot_everywhere_names_the_listed_sites_that_keep_it", async () => {
    expect(await hideEverywhere([site(false)], "Alt+L")).toBe(
      t("options.sites.hiddenElsewhere", "Alt+L"),
    );
  });

  test("hiding_the_dot_everywhere_says_so_when_no_listed_site_keeps_it", async () => {
    expect(await hideEverywhere([site(true)], "Alt+L")).toBe(t("note.hidden", "Alt+L"));
  });
});
