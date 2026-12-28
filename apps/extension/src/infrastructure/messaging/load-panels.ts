import type { PanelKit } from "../../presentation/shell/panels/panel-kit";
import { askWorker } from "./ask-worker";

let loading: Promise<PanelKit> | undefined;

async function requestPanels(): Promise<PanelKit> {
  await askWorker({ type: "lambe/load-panels" });

  if (globalThis.lambePanels === undefined) throw new Error("The panels did not load.");

  return globalThis.lambePanels;
}

export function loadPanels(): Promise<PanelKit> {
  loading ??= requestPanels().finally(() => {
    loading = undefined;
  });

  return loading;
}
