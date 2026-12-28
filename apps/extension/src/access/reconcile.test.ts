import { describe, expect, mock, test } from "bun:test";
import { defaultSettings, type Settings } from "@lambe/settings/domain/settings";
import { SETTINGS_KEY, SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { fakeStorageArea } from "@lambe/settings/infrastructure/testing/fake-storage-area";
import { OPTIONAL_HOSTS, YOUTUBE_MATCHES } from "../permissions";
import { reconcile } from "./reconcile";
import type { Registration } from "./registrations";
import type { ScriptRegistrar } from "./script-registrar";
import { fakeHostAccess } from "./testing/fake-host-access";

const fakeChrome = (settings: Partial<Settings>, origins: string[]) => {
  const storage = fakeStorageArea({ [SETTINGS_KEY]: { ...defaultSettings("en"), ...settings } });
  const scripts = new Map<string, Registration>();
  const { access, origins: granted } = fakeHostAccess({ granted: origins });
  let staleSnapshot: Registration[] | undefined;

  const registrar = {
    registered: mock(async () => {
      const snapshot = staleSnapshot ?? [...scripts.values()];

      staleSnapshot = undefined;

      return snapshot;
    }),
    register: mock(async (registrations: Registration[]) => {
      const duplicate = registrations.find((registration) => scripts.has(registration.id));

      if (duplicate !== undefined) throw new Error(`Duplicate script ID '${duplicate.id}'`);

      for (const registration of registrations) scripts.set(registration.id, registration);
    }),
    update: mock(async (registrations: Registration[]) => {
      for (const registration of registrations) scripts.set(registration.id, registration);
    }),
    unregister: mock(async (ids: string[]) => {
      const missing = ids.find((id) => !scripts.has(id));

      if (missing !== undefined) throw new Error(`Nonexistent script ID '${missing}'`);

      for (const id of ids) scripts.delete(id);
    }),
  } satisfies ScriptRegistrar;

  const deps = { settings: new SettingsStore(storage.area, "en"), access, registrar };

  return {
    deps,
    registrar,
    ids: () => [...scripts.keys()].sort(),
    revoke: (origin: string) => granted.splice(granted.indexOf(origin), 1),
    serveStaleSnapshot: (snapshot: Registration[]) => {
      staleSnapshot = snapshot;
    },
    scripts,
    storage,
  };
};

const YOUTUBE_IDS = [
  "lambe-youtube",
  "lambe-youtube-embed",
  "lambe-youtube-embed-main",
  "lambe-youtube-main",
];

describe("reconcile", () => {
  test("reconcile_is_idempotent", async () => {
    const chrome = fakeChrome({ bubbleEverywhere: true, youtube: true }, OPTIONAL_HOSTS);

    await reconcile(chrome.deps);
    await reconcile(chrome.deps);

    expect(chrome.ids()).toEqual(["lambe-page", ...YOUTUBE_IDS]);
    expect(chrome.registrar.register).toHaveBeenCalledTimes(1);
    expect(chrome.registrar.unregister).not.toHaveBeenCalled();
  });

  test("removed_permission_unregisters_its_scripts", async () => {
    const chrome = fakeChrome({ youtube: true, bubbleEverywhere: true }, [
      ...OPTIONAL_HOSTS,
      ...YOUTUBE_MATCHES,
    ]);

    await reconcile(chrome.deps);
    chrome.revoke("http://*/*");
    await reconcile(chrome.deps);

    expect(chrome.ids()).toEqual(YOUTUBE_IDS);
    expect(chrome.storage.stored(SETTINGS_KEY)).toMatchObject({ bubbleEverywhere: true });
  });

  test("changed_registration_is_updated_in_place", async () => {
    const chrome = fakeChrome({ youtube: true }, YOUTUBE_MATCHES);

    await reconcile(chrome.deps);

    const current = chrome.scripts.get("lambe-youtube");

    if (current === undefined) throw new Error("lambe-youtube should be registered");

    chrome.scripts.set("lambe-youtube", { ...current, css: [] });
    await reconcile(chrome.deps);

    expect(chrome.registrar.update).toHaveBeenCalledWith([current]);
    expect(chrome.registrar.unregister).not.toHaveBeenCalled();
    expect(chrome.scripts.get("lambe-youtube")).toEqual(current);
    expect(chrome.ids()).toEqual(YOUTUBE_IDS);
  });

  test("scripts_chrome_lists_in_another_order_are_left_alone", async () => {
    const chrome = fakeChrome({ youtube: true }, OPTIONAL_HOSTS);

    await reconcile(chrome.deps);

    for (const [id, script] of chrome.scripts)
      chrome.scripts.set(id, { ...script, matches: script.matches.toReversed() });

    await reconcile(chrome.deps);

    expect(chrome.registrar.update).not.toHaveBeenCalled();
  });

  test("already_registered_id_does_not_throw", async () => {
    const chrome = fakeChrome({ youtube: true }, YOUTUBE_MATCHES);

    await reconcile(chrome.deps);
    chrome.serveStaleSnapshot([]);
    await reconcile(chrome.deps);

    expect(chrome.registrar.register).toHaveBeenCalledTimes(2);
    expect(chrome.ids()).toEqual(YOUTUBE_IDS);
  });

  test("already_removed_id_does_not_throw", async () => {
    const chrome = fakeChrome({ youtube: true }, YOUTUBE_MATCHES);

    await reconcile(chrome.deps);

    const snapshot = [...chrome.scripts.values()];

    chrome.scripts.clear();
    chrome.revoke(YOUTUBE_MATCHES[0] ?? "");
    chrome.serveStaleSnapshot(snapshot);
    await reconcile(chrome.deps);

    expect(chrome.ids()).toEqual([]);
  });
});
