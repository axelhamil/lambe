import { LOAD_PANELS_MESSAGE } from "../messaging/load-panels.contract";
import type { PanelKit } from "./panel-kit";

let loading: Promise<PanelKit> | undefined;

async function requestPanels(): Promise<PanelKit> {
  await chrome.runtime.sendMessage(LOAD_PANELS_MESSAGE);

  if (globalThis.lambePanels === undefined) throw new Error("The panels did not load.");

  return globalThis.lambePanels;
}

export function loadPanels(): Promise<PanelKit> {
  loading ??= requestPanels().finally(() => {
    loading = undefined;
  });

  return loading;
}
