import type { PageTranslationService } from "@lambe/translation/application/page-translation.service";
import { isShowingTranslation } from "@lambe/translation/application/view-state";

type RemadePage = Pick<PageTranslationService, "state" | "subscribe" | "toggle" | "retranslate">;

export interface PageRemaker {
  toggle(): Promise<void>;
  modelChanged(): Promise<void>;
}

export function pageRemaker(page: RemadePage): PageRemaker {
  let translatedOnce = false;
  let outdated = false;

  page.subscribe(({ kind }) => {
    if (kind !== "original") translatedOnce = true;
  });

  const remake = (): Promise<void> => {
    outdated = false;

    return page.retranslate();
  };

  return {
    async toggle() {
      if (outdated && !isShowingTranslation(page.state())) return remake();

      return page.toggle();
    },
    async modelChanged() {
      if (page.state().kind !== "original") return remake();

      outdated = translatedOnce;
    },
  };
}
