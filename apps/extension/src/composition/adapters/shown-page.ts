import type { PortBatchTranslator } from "@lambe/batches/infrastructure/messaging/port-batch-translator";
import type { PageTranslationService } from "@lambe/pages/application/sessions/page-translation.service";
import type { DomPageSurface } from "@lambe/pages/infrastructure/dom/surface/dom-page-surface";
import { isShowingTranslation } from "@lambe/translation/application/view-state";
import type { ShownPage } from "../../application/pages/ports/shown-page";

export interface PageParts {
  page: PageTranslationService;
  surface: DomPageSurface;
  translator: PortBatchTranslator;
}

export function shownPage({ page, surface, translator }: PageParts): ShownPage {
  return {
    isOriginal: () => page.state().kind === "original",
    isTranslated: () => isShowingTranslation(page.state()),
    leavesTextOut: () => page.leavesTextOut(),
    brief: () => surface.readBrief(),
    warmUp: () => translator.warmUp(),
    open: () => page.openPage(),
    toggle: () => page.toggle(),
    retranslate: () => page.retranslate(),
    translateMenus: () => page.translateMenus(),
    retry: () => page.retry(),
    outdate: () => page.outdate(),
    changeTarget: (target) => page.retarget(target),
    changeView: (isBilingual) => page.pair(isBilingual),
    passageAt: (point) => surface.passageAt(point),
    togglePassage: (id) => page.togglePassage(id),
  };
}
