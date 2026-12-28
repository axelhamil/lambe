import { describe, expect, mock, test } from "bun:test";
import type { AccessNeeds } from "../../domain/access-needs";
import { OPTIONAL_HOSTS, YOUTUBE_MATCHES } from "../../domain/hosts";
import type { Registration } from "../../domain/registrations/registrations";
import type { ScriptRegistrar } from "../ports/script-registrar";
import { SyncQueue } from "../sessions/sync-queue";
import { fakeAccessRules } from "../testing/fake-access-rules";
import { fakeHostAccess } from "../testing/fake-host-access";
import { SyncScriptsUseCase } from "./sync-scripts.use-case";

const fakeChrome = (needs: Partial<AccessNeeds>, origins: string[]) => {
  const { rules, stored } = fakeAccessRules(needs);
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

  const syncScripts = new SyncScriptsUseCase({ rules, access, registrar, queue: new SyncQueue() });

  return {
    sync: () => syncScripts.execute(),
    registrar,
    ids: () => [...scripts.keys()].sort(),
    revoke: (origin: string) => granted.splice(granted.indexOf(origin), 1),
    serveStaleSnapshot: (snapshot: Registration[]) => {
      staleSnapshot = snapshot;
    },
    scripts,
    stored,
  };
};

const YOUTUBE_IDS = [
  "lambe-youtube",
  "lambe-youtube-embed",
  "lambe-youtube-embed-main",
  "lambe-youtube-main",
];

describe("SyncScripts", () => {
  test("reconcile_is_idempotent", async () => {
    const chrome = fakeChrome({ bubbleEverywhere: true, youtube: true }, OPTIONAL_HOSTS);

    await chrome.sync();
    await chrome.sync();

    expect(chrome.ids()).toEqual(["lambe-page", ...YOUTUBE_IDS]);
    expect(chrome.registrar.register).toHaveBeenCalledTimes(1);
    expect(chrome.registrar.unregister).not.toHaveBeenCalled();
  });

  test("removed_permission_unregisters_its_scripts", async () => {
    const chrome = fakeChrome({ youtube: true, bubbleEverywhere: true }, [
      ...OPTIONAL_HOSTS,
      ...YOUTUBE_MATCHES,
    ]);

    await chrome.sync();
    chrome.revoke("http://*/*");
    await chrome.sync();

    expect(chrome.ids()).toEqual(YOUTUBE_IDS);
    expect(chrome.stored()).toMatchObject({ bubbleEverywhere: true });
  });

  test("changed_registration_is_updated_in_place", async () => {
    const chrome = fakeChrome({ youtube: true }, YOUTUBE_MATCHES);

    await chrome.sync();

    const current = chrome.scripts.get("lambe-youtube");

    if (current === undefined) throw new Error("lambe-youtube should be registered");

    chrome.scripts.set("lambe-youtube", { ...current, css: [] });
    await chrome.sync();

    expect(chrome.registrar.update).toHaveBeenCalledWith([current]);
    expect(chrome.registrar.unregister).not.toHaveBeenCalled();
    expect(chrome.scripts.get("lambe-youtube")).toEqual(current);
    expect(chrome.ids()).toEqual(YOUTUBE_IDS);
  });

  test("scripts_chrome_lists_in_another_order_are_left_alone", async () => {
    const chrome = fakeChrome({ youtube: true }, OPTIONAL_HOSTS);

    await chrome.sync();

    for (const [id, script] of chrome.scripts)
      chrome.scripts.set(id, { ...script, matches: script.matches.toReversed() });

    await chrome.sync();

    expect(chrome.registrar.update).not.toHaveBeenCalled();
  });

  test("already_registered_id_does_not_throw", async () => {
    const chrome = fakeChrome({ youtube: true }, YOUTUBE_MATCHES);

    await chrome.sync();
    chrome.serveStaleSnapshot([]);
    await chrome.sync();

    expect(chrome.registrar.register).toHaveBeenCalledTimes(2);
    expect(chrome.ids()).toEqual(YOUTUBE_IDS);
  });

  test("already_removed_id_does_not_throw", async () => {
    const chrome = fakeChrome({ youtube: true }, YOUTUBE_MATCHES);

    await chrome.sync();

    const snapshot = [...chrome.scripts.values()];

    chrome.scripts.clear();
    chrome.revoke(YOUTUBE_MATCHES[0] ?? "");
    chrome.serveStaleSnapshot(snapshot);
    await chrome.sync();

    expect(chrome.ids()).toEqual([]);
  });
});
