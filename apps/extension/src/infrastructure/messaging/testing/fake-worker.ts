import { withChange } from "@lambe/settings/domain/settings-change";
import { SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { workerMessageSchema } from "../worker-messages";

export async function answerAsWorker(payload: unknown): Promise<unknown> {
  const message = workerMessageSchema.parse(JSON.parse(JSON.stringify(payload)));

  if (message.type !== "lambe/save-setting") return undefined;

  const store = new SettingsStore(chrome.storage.local, "en");
  const saved = await store.update((current) => withChange(current, message.change));

  return saved.isSuccess;
}
