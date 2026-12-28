import { defaultSettings } from "@lambe/settings/domain/settings";
import { SecretsStore } from "@lambe/settings/infrastructure/chrome/secrets-store";
import { SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { fakeStorageArea } from "@lambe/settings/infrastructure/testing/fake-storage-area";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { TooltipProvider } from "../../ui/components/tooltip";
import { SettingsProvider } from "../use-settings";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

export async function renderWithSettings(ui: ReactNode, initial: Record<string, unknown> = {}) {
  const storage = fakeStorageArea(initial);
  const store = new SettingsStore(storage.area, "en");
  const loaded = await store.load();
  const container = document.createElement("div");
  const root = createRoot(container);

  document.body.replaceChildren(container);

  await act(async () => {
    root.render(
      <SettingsProvider
        store={store}
        secrets={new SecretsStore(storage.area)}
        initial={loaded}
        defaults={defaultSettings("en")}
        uiLanguage="en"
      >
        <TooltipProvider>{ui}</TooltipProvider>
      </SettingsProvider>,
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
