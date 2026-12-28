import { SyncQueue } from "@lambe/access/application/sessions/sync-queue";
import { SyncScriptsUseCase } from "@lambe/access/application/use-cases/sync-scripts.use-case";
import { chromeHostAccess } from "@lambe/access/infrastructure/chrome/chrome-host-access";
import { chromeScriptRegistrar } from "@lambe/access/infrastructure/chrome/chrome-script-registrar";
import type { SettingsRepository } from "@lambe/settings/application/ports/settings-repository";
import { accessRules } from "../adapters/access-rules";

export function keepScriptsRegistered(settings: SettingsRepository): void {
  const syncScripts = new SyncScriptsUseCase({
    rules: accessRules(settings),
    access: chromeHostAccess,
    registrar: chromeScriptRegistrar,
    queue: new SyncQueue(),
  });
  const resync = (): void => {
    void syncScripts.execute();
  };

  chrome.runtime.onInstalled.addListener(resync);
  chrome.runtime.onStartup.addListener(resync);
  chrome.permissions.onAdded.addListener(resync);
  chrome.permissions.onRemoved.addListener(resync);
  settings.subscribe(resync);
  resync();
}
