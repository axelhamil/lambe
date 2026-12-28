import { TRANSLATE_PORT_NAME } from "@lambe/batches/infrastructure/messaging/translate-batch.contract";
import type { RuntimePort } from "@lambe/translation/application/ports/runtime-port";

export function connectWorker(): RuntimePort {
  const port = chrome.runtime.connect({ name: TRANSLATE_PORT_NAME });

  port.onDisconnect.addListener(() => {
    void chrome.runtime.lastError;
  });

  return port;
}
