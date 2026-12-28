import { chromeHostAccess } from "@lambe/access/infrastructure/chrome/chrome-host-access";
import { SecretsStore } from "@lambe/settings/infrastructure/chrome/secrets-store";
import { SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { fakeStorageArea } from "@lambe/settings/infrastructure/testing/fake-storage-area";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { OptionsProvider } from "../../../presentation/shell/options-page/options-context";
import { TooltipProvider } from "../../../presentation/shell/ui/components/tooltip";
import { optionsKit } from "../options-kit";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

export async function renderWithSettings(ui: ReactNode, initial: Record<string, unknown> = {}) {
  const storage = fakeStorageArea(initial);

  Object.assign(chrome, { storage: { local: storage.area } });

  const store = new SettingsStore(storage.area, "en");
  const loaded = await store.load();
  const kit = optionsKit({
    store,
    secrets: new SecretsStore(storage.area),
    hostAccess: chromeHostAccess,
    fetch: (input, init) => globalThis.fetch(input, init),
    uiLanguage: "en",
  });
  const container = document.createElement("div");
  const root = createRoot(container);

  document.body.replaceChildren(container);

  await act(async () => {
    root.render(
      <OptionsProvider kit={kit} initial={loaded}>
        <TooltipProvider>{ui}</TooltipProvider>
      </OptionsProvider>,
    );
  });

  const unmount = async (): Promise<void> => {
    await act(async () => root.unmount());
  };

  return { storage, store, container, unmount };
}

export function buttonNamed(container: HTMLElement, name: string): HTMLButtonElement | undefined {
  return [...container.querySelectorAll("button")].find((button) => button.textContent === name);
}
