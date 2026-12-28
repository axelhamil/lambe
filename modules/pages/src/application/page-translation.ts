import type { BatchTranslator } from "@lambe/translation/application/ports/batch-translator";
import type { LanguageDetector } from "@lambe/translation/application/ports/language-detector";
import { ViewStateStore } from "@lambe/translation/application/view-state";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { PageSurface, SurfaceListener } from "./ports/page-surface";
import type { PageTranslationStatus } from "./ports/page-translation-status";
import { BlockTranslator } from "./services/block-translator";
import { PageWriter } from "./services/page-writer";
import { SlotRepair } from "./services/slot-repair";
import { BlockRequests, type RequestLimits } from "./sessions/block-requests";
import { LanguageTriage } from "./sessions/language-triage";
import { PageBlocks } from "./sessions/page-blocks";
import { PageOpening } from "./sessions/page-opening";
import { PageSession } from "./sessions/page-session";
import { PageVisits } from "./sessions/page-visits";
import { PassageReading } from "./sessions/passage-reading";
import { ChangePageViewUseCase } from "./use-cases/change-page-view.use-case";
import { ChangeTargetLanguageUseCase } from "./use-cases/change-target-language.use-case";
import { ClosePageUseCase } from "./use-cases/close-page.use-case";
import { FollowBlockProximityUseCase } from "./use-cases/follow-block-proximity.use-case";
import { ForgetDetachedBlocksUseCase } from "./use-cases/forget-detached-blocks.use-case";
import { OpenPageUseCase } from "./use-cases/open-page.use-case";
import { OutdatePageTranslationUseCase } from "./use-cases/outdate-page-translation.use-case";
import { RetranslatePageUseCase } from "./use-cases/retranslate-page.use-case";
import { RetryPageTranslationUseCase } from "./use-cases/retry-page-translation.use-case";
import { TogglePageTranslationUseCase } from "./use-cases/toggle-page-translation.use-case";
import { TogglePassageUseCase } from "./use-cases/toggle-passage.use-case";
import { TranslateFoundBlocksUseCase } from "./use-cases/translate-found-blocks.use-case";
import { TranslateMenusUseCase } from "./use-cases/translate-menus.use-case";

export interface PageTranslationDeps extends RequestLimits {
  surface: PageSurface;
  translator: BatchTranslator;
  detector: LanguageDetector;
  target: LanguageCode;
}

export interface PageTranslation {
  status: PageTranslationStatus;
  toggle: TogglePageTranslationUseCase;
  retry: RetryPageTranslationUseCase;
  retranslate: RetranslatePageUseCase;
  translateMenus: TranslateMenusUseCase;
  changeTarget: ChangeTargetLanguageUseCase;
  changeView: ChangePageViewUseCase;
  outdate: OutdatePageTranslationUseCase;
  close: ClosePageUseCase;
  open: OpenPageUseCase;
  togglePassage: TogglePassageUseCase;
}

function surfaceListener(
  visits: PageVisits,
  blocks: PageBlocks,
  requests: BlockRequests,
): SurfaceListener {
  const translateFound = new TranslateFoundBlocksUseCase(visits, blocks, requests);
  const followProximity = new FollowBlockProximityUseCase(requests);
  const forgetDetached = new ForgetDetachedBlocksUseCase(requests);

  return {
    onBlocks: (found) => translateFound.execute(found),
    onProximity: (id, rank) => followProximity.execute(id, rank),
    onDetached: (ids) => forgetDetached.execute(ids),
  };
}

export function createPageTranslation(deps: PageTranslationDeps): PageTranslation {
  const { surface, detector } = deps;
  const views = new ViewStateStore();
  const visits = new PageVisits(surface, detector);
  const blocks = new PageBlocks((key) => requests.gaveUpOn(key));
  const reading = new PassageReading(surface, blocks);
  const triage = new LanguageTriage(blocks, detector, deps.target);
  const translator = new BlockTranslator(deps.translator, surface, triage);
  const repair = new SlotRepair(translator, triage, deps.maxSegmentsPerRequest);
  const writer = new PageWriter(surface, blocks, reading);
  const requests: BlockRequests = new BlockRequests({
    views,
    visits,
    tools: { blocks, reading, triage, translator, repair, writer },
    limits: deps,
    drained: (failure) => session.afterDrain(failure),
  });
  const listener = surfaceListener(visits, blocks, requests);
  const opening = new PageOpening({ surface, visits, blocks, requests, listener });
  const session: PageSession = new PageSession({
    views,
    visits,
    opening,
    blocks,
    reading,
    requests,
    writer,
  });

  return {
    status: {
      state: () => views.current(),
      subscribe: (listen) => views.subscribe(listen),
      followPassages: (listen) => reading.follow(listen),
      leavesTextOut: () => blocks.leavesTextOut(),
      whenIdle: () => requests.whenIdle(),
    },
    toggle: new TogglePageTranslationUseCase(session, views),
    retry: new RetryPageTranslationUseCase(session, views, blocks, reading, requests),
    retranslate: new RetranslatePageUseCase(session, visits, opening, blocks),
    translateMenus: new TranslateMenusUseCase(session, views, blocks),
    changeTarget: new ChangeTargetLanguageUseCase(session, triage, blocks, requests, reading),
    changeView: new ChangePageViewUseCase(reading, triage),
    outdate: new OutdatePageTranslationUseCase(session),
    close: new ClosePageUseCase(session, opening),
    open: new OpenPageUseCase(opening, views),
    togglePassage: new TogglePassageUseCase(session, views, blocks, reading, requests),
  };
}
