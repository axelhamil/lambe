import { chromeHostAccess } from "@lambe/access/infrastructure/chrome/chrome-host-access";
import { SecretsStore } from "@lambe/settings/infrastructure/chrome/secrets-store";
import { SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { z } from "zod/mini";
import { App } from "../../src/composition/options/app";
import { optionsKit } from "../../src/composition/options/options-kit";
import { t } from "../../src/presentation/shell/i18n/t";
import { OptionsProvider } from "../../src/presentation/shell/options-page/options-context";
import "./options.css";

z.config(z.locales.en());

async function start(container: HTMLElement): Promise<void> {
  const uiLanguage = chrome.i18n.getUILanguage();
  const store = new SettingsStore(chrome.storage.local, uiLanguage);
  const secrets = new SecretsStore(chrome.storage.local);
  const kit = optionsKit({
    store,
    secrets,
    hostAccess: chromeHostAccess,
    fetch: (input, init) => globalThis.fetch(input, init),
    uiLanguage,
  });
  const initial = await store.load();

  document.documentElement.lang = uiLanguage;
  document.title = t("options.shell.documentTitle");

  createRoot(container).render(
    <StrictMode>
      <OptionsProvider kit={kit} initial={initial}>
        <App />
      </OptionsProvider>
    </StrictMode>,
  );
}

function followScheme(): void {
  const scheme = window.matchMedia("(prefers-color-scheme: dark)");
  const apply = (): void => {
    document.documentElement.classList.toggle("dark", scheme.matches);
  };

  apply();
  scheme.addEventListener("change", apply);
}

followScheme();

const container = document.getElementById("root");

if (container) void start(container);
