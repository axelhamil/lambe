import type { PortBatchTranslator } from "@lambe/batches/infrastructure/messaging/port-batch-translator";
import { SelectionTranslation } from "@lambe/selection/application/sessions/selection-translation";
import { writingDirectionOf } from "@lambe/selection/application/use-cases/writing-direction";
import type { LanguageDetector } from "@lambe/translation/application/ports/language-detector";
import type { SelectionRequests } from "../../application/selection/ports/selection-requests";

export function selectionRequests(
  translator: PortBatchTranslator,
  detector: LanguageDetector,
): SelectionRequests {
  let current: SelectionTranslation | undefined;

  return {
    directionOf: (text, place) => writingDirectionOf(text, place, detector),
    warmUp: () => translator.warmUp(),
    async start({ text, ...request }, onView) {
      current = new SelectionTranslation(
        { ...request, translator, capacity: translator, detector },
        text,
        onView,
      );
      await current.start();
    },
    retry: async () => current?.start(),
    stop() {
      current?.cancel();
      current = undefined;
      translator.close();
    },
  };
}
