import type { SettingsScreen } from "../../application/settings/ports/settings-screen";
import { tellWorker } from "../../infrastructure/messaging/ask-worker";

export function settingsScreen(signal: AbortSignal): SettingsScreen {
  return {
    open: () => tellWorker({ type: "lambe/open-options" }),
    onReturn: (listener) => window.addEventListener("focus", listener, { once: true, signal }),
  };
}
