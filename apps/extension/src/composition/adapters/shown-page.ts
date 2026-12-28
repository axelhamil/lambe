import type { PortBatchTranslator } from "@lambe/batches/infrastructure/messaging/port-batch-translator";
import type { PageTranslation } from "@lambe/pages/application/page-translation";
import type { DomPageSurface } from "@lambe/pages/infrastructure/dom/surface/dom-page-surface";
import { isShowingTranslation } from "@lambe/translation/domain/state/view-state";
import type { ShownPage } from "../../application/pages/ports/shown-page";

export interface PageParts {
  page: PageTranslation;
  surface: DomPageSurface;
  translator: PortBatchTranslator;
}

export function shownPage({ page, surface, translator }: PageParts): ShownPage {
  return {
    isOriginal: () => page.status.state().kind === "original",
    isTranslated: () => isShowingTranslation(page.status.state()),
    leavesTextOut: () => page.status.leavesTextOut(),
    brief: () => surface.readBrief(),
    warmUp: () => translator.warmUp(),
    open: () => page.open.execute(),
    toggle: () => page.toggle.execute(),
    retranslate: () => page.retranslate.execute(),
    translateMenus: () => page.translateMenus.execute(),
    retry: () => page.retry.execute(),
    outdate: () => page.outdate.execute(),
    changeTarget: (target) => void page.changeTarget.execute({ target: target.value }),
    changeView: (isBilingual) => page.changeView.execute({ bilingual: isBilingual }),
    passageAt: (point) => surface.passageAt(point),
    togglePassage: (id) => void page.togglePassage.execute({ passageId: id.value }),
  };
}
