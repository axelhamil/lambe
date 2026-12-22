import { createPanelKit } from "../create-panel-kit";

const ACT_ENVIRONMENT = "IS_REACT_ACT_ENVIRONMENT";

const RENDER_MS = 10;

let actEnvironment: unknown;

export function installPanels(): void {
  actEnvironment = Reflect.get(globalThis, ACT_ENVIRONMENT);
  Reflect.set(globalThis, ACT_ENVIRONMENT, false);
  globalThis.lambePanels = createPanelKit("");
}

export function removePanels(): void {
  Reflect.set(globalThis, ACT_ENVIRONMENT, actEnvironment);
  globalThis.lambePanels = undefined;
}

export const settled = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, RENDER_MS));
