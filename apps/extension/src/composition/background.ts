import { extensionOriginOf } from "@lambe/access/domain/patterns/site-pattern";
import { StorageTranslationCache } from "@lambe/batches/infrastructure/cache/storage-translation-cache";
import { SessionLeaseStore } from "@lambe/providers/infrastructure/chrome/session-lease-store";
import { memoryOf } from "@lambe/providers/infrastructure/provider-factory";
import { createModelKeeper } from "@lambe/providers/model-keeper.module";
import { SecretsStore } from "@lambe/settings/infrastructure/chrome/secrets-store";
import { SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { WorkerHost } from "../application/worker/sessions/worker-host";
import { createLogger, debugSetting } from "../infrastructure/logging/logger";
import { keepScriptsRegistered } from "./worker/script-registrations";
import { serveTabActivation } from "./worker/tab-activation";
import { serveTranslations } from "./worker/translation-port";
import { type WorkerEnv, workerBuilder } from "./worker/worker-builder";
import { serveMessages } from "./worker/worker-messages";

function workerEnv(settings: SettingsStore): WorkerEnv {
  const env = {
    fetch: globalThis.fetch.bind(globalThis),
    origin: extensionOriginOf(chrome.runtime.id),
    now: Date.now,
    log: createLogger(debugSetting(settings)),
  };
  const keeper = createModelKeeper({
    leases: new SessionLeaseStore(chrome.storage.session),
    memoryOf: (target) => memoryOf(target, env),
    currentTarget: async () => (await settings.load()).settings.provider,
    pause: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: env.now,
    log: env.log,
  });

  settings.subscribe(() => keeper.reviewModels());

  return { ...env, cache: new StorageTranslationCache(chrome.storage.local), keeper };
}

function workerHost(env: WorkerEnv, settings: SettingsStore): WorkerHost {
  return new WorkerHost({
    settings,
    secrets: new SecretsStore(chrome.storage.local),
    build: workerBuilder(env),
  });
}

function welcomeOnInstall(): void {
  chrome.runtime.onInstalled.addListener(({ reason }) => {
    if (reason !== "install") return;

    void chrome.runtime.openOptionsPage().catch((cause: unknown) => {
      console.error("Lambë could not open its settings.", cause);
    });
  });
}

export function startBackground(): void {
  const settings = new SettingsStore(chrome.storage.local, chrome.i18n.getUILanguage());
  const env = workerEnv(settings);
  const host = workerHost(env, settings);

  keepScriptsRegistered(settings);
  serveTabActivation(settings);
  serveMessages({ env, host, settings });
  serveTranslations(env, host);
  welcomeOnInstall();
}
