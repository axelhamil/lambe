import { PortBatchTranslator } from "@lambe/batches/infrastructure/messaging/port-batch-translator";
import type { EventBus } from "@lambe/kernel/event-bus";
import { createPageTranslation } from "@lambe/pages/application/page-translation";
import { DomPageSurface } from "@lambe/pages/infrastructure/dom/surface/dom-page-surface";
import type { SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import { ChromeLanguageDetector } from "@lambe/translation/infrastructure/chrome/chrome-language-detector";
import { loadRuntimeConfig } from "../../application/runtime-config";
import { connectWorker } from "../../infrastructure/messaging/connect-worker";
import type { PageParts } from "../adapters/shown-page";

export const pageDetector = new ChromeLanguageDetector((text) => chrome.i18n.detectLanguage(text));

function blockIds(): () => BlockId {
  let next = 0;

  return () => {
    next += 1;

    return BlockId.create(`lambe-${next}`).getValue();
  };
}

export async function buildPage(store: SettingsStore, events: EventBus): Promise<PageParts> {
  const config = await loadRuntimeConfig(store);
  const translator = new PortBatchTranslator(connectWorker);
  const surface = new DomPageSurface({ doc: document, window, ids: blockIds() });
  const page = createPageTranslation({
    surface,
    translator,
    capacity: translator,
    detector: pageDetector,
    target: config.target,
    events,
    maxConcurrency: config.provider.concurrency,
    maxSegmentsPerRequest: config.maxSegmentsPerRequest,
    firstRequestSegments: config.firstRequestSegments,
  });

  page.status.subscribe((state) => {
    if (state.kind === "error") console.warn(`Lambë: ${state.error.message}`);

    if (state.kind === "original") translator.close();
  });

  return { page, surface, translator };
}
