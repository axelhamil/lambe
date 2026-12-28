import type { SettingsChange } from "@lambe/settings/domain/settings-change";
import { z } from "zod/mini";
import type { WorkerMessage } from "./worker-messages";

const shortcutSchema = z.catch(z.string(), "");

const modelsSchema = z.catch(z.optional(z.array(z.string())), undefined);

export async function askWorker(message: WorkerMessage): Promise<unknown> {
  return chrome.runtime.sendMessage(message);
}

export function tellWorker(message: WorkerMessage): void {
  void askWorker(message).catch((cause: unknown) => {
    console.error("Lambë could not reach its worker.", cause);
  });
}

export async function askShortcut(): Promise<string> {
  return shortcutSchema.parse(await askWorker({ type: "lambe/shortcut" }));
}

export async function askInstalledModels(): Promise<string[] | undefined> {
  return modelsSchema.parse(await askWorker({ type: "lambe/installed-models" }));
}

export async function saveSetting(change: SettingsChange): Promise<boolean> {
  try {
    const isSaved = (await askWorker({ type: "lambe/save-setting", change })) === true;

    if (!isSaved) console.warn("Lambë could not save a setting.", change.kind);

    return isSaved;
  } catch (cause) {
    console.error("Lambë could not save a setting.", change.kind, cause);

    return false;
  }
}
