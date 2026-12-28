import type { EventBus } from "@lambe/kernel/event-bus";
import { Option } from "@lambe/kernel/option";
import type { BatchTranslator } from "@lambe/translation/application/ports/batch-translator";
import type { LanguageDetector } from "@lambe/translation/application/ports/language-detector";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { AwaitedPassagesChangedEvent } from "../domain/translation/events/awaited-passages-changed.event";
import { OriginalPageShownEvent } from "../domain/translation/events/original-page-shown.event";
import { PageTranslatedEvent } from "../domain/translation/events/page-translated.event";
import { PageTranslationFailedEvent } from "../domain/translation/events/page-translation-failed.event";
import { PageTranslationStartedEvent } from "../domain/translation/events/page-translation-started.event";
import { TargetLanguageChangedEvent } from "../domain/translation/events/target-language-changed.event";
import { PageTranslation as PageTranslationAggregate } from "../domain/translation/page-translation.aggregate";
import { OutdatePageTranslationOnTargetLanguageChanged } from "./event-handlers/outdate-page-translation.on-target-language-changed";
import { TellViewersOnPageStateChanged } from "./event-handlers/tell-viewers.on-page-state-changed";
import type { PageSurface, SurfaceListener } from "./ports/page-surface";
import type { PageTranslationStatus } from "./ports/page-translation-status";
import { BlockTranslator } from "./services/block-translator";
import { PageReading } from "./services/page-reading";
import { SlotRepair } from "./services/slot-repair";
import { BlockRequests, type RequestLimits } from "./sessions/block-requests";
import { LanguageTriage } from "./sessions/language-triage";
import { PageBlocks } from "./sessions/page-blocks";
import { PageOpening } from "./sessions/page-opening";
import { PageViewers } from "./sessions/page-viewers";
import { PageVisits } from "./sessions/page-visits";
import { ChangePageViewUseCase } from "./use-cases/change-page-view.use-case";
import { ChangeTargetLanguageUseCase } from "./use-cases/change-target-language.use-case";
import { ClosePageUseCase } from "./use-cases/close-page.use-case";
import { FollowBlockProximityUseCase } from "./use-cases/follow-block-proximity.use-case";
import { ForgetDetachedBlocksUseCase } from "./use-cases/forget-detached-blocks.use-case";
import { OpenPageUseCase } from "./use-cases/open-page.use-case";
import { OutdatePageTranslationUseCase } from "./use-cases/outdate-page-translation.use-case";
import { RetranslatePageUseCase } from "./use-cases/retranslate-page.use-case";
import { RetryPageTranslationUseCase } from "./use-cases/retry-page-translation.use-case";
import { SettlePageTranslationUseCase } from "./use-cases/settle-page-translation.use-case";
import { TogglePageTranslationUseCase } from "./use-cases/toggle-page-translation.use-case";
import { TogglePassageUseCase } from "./use-cases/toggle-passage.use-case";
import { TranslateBatchUseCase } from "./use-cases/translate-batch.use-case";
import { TranslateFoundBlocksUseCase } from "./use-cases/translate-found-blocks.use-case";
import { TranslateMenusUseCase } from "./use-cases/translate-menus.use-case";

export interface PageTranslationDeps extends RequestLimits {
  surface: PageSurface;
  translator: BatchTranslator;
  detector: LanguageDetector;
  target: LanguageCode;
  events: EventBus;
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

interface Reactions {
  events: EventBus;
  viewers: PageViewers;
  outdate: OutdatePageTranslationUseCase;
}

function subscribeReactions({ events, viewers, outdate }: Reactions): void {
  const tellState = new TellViewersOnPageStateChanged(viewers);
  const outdatePage = new OutdatePageTranslationOnTargetLanguageChanged(outdate);

  for (const stateChanged of [
    PageTranslationStartedEvent,
    PageTranslatedEvent,
    PageTranslationFailedEvent,
    OriginalPageShownEvent,
  ])
    events.subscribe(stateChanged, () => tellState.handle());

  events.subscribe(TargetLanguageChangedEvent, () => outdatePage.handle());
}

export function createPageTranslation(deps: PageTranslationDeps): PageTranslation {
  const { surface, detector, events } = deps;
  const page = new PageTranslationAggregate(deps.target);
  const viewers = new PageViewers(page);
  const visits = new PageVisits(surface, detector);
  const blocks = new PageBlocks(page);
  const triage = new LanguageTriage(page, blocks, detector);
  const translator = new BlockTranslator(deps.translator, surface, page, triage);
  const repair = new SlotRepair(translator, triage, deps.maxSegmentsPerRequest);
  const translateBatch = new TranslateBatchUseCase({
    page,
    visits,
    blocks,
    triage,
    translator,
    repair,
    surface,
    viewers,
    events,
  });
  const requests = new BlockRequests({
    page,
    visits,
    blocks,
    triage,
    translateBatch,
    limits: deps,
  });
  const settlePage = new SettlePageTranslationUseCase(page, requests, events);
  const translateFound = new TranslateFoundBlocksUseCase(page, visits, requests);
  const followProximity = new FollowBlockProximityUseCase(requests);
  const forgetDetached = new ForgetDetachedBlocksUseCase(page, requests, events);
  const listener: SurfaceListener = {
    onBlocks: (found) => translateFound.execute(found),
    onProximity: (id, rank) => followProximity.execute(id, rank),
    onDetached: (ids) => forgetDetached.execute(ids),
  };
  const opening = new PageOpening({
    surface,
    visits,
    blocks,
    requests,
    listener,
    failed: (error) => settlePage.execute({ failure: Option.some(error) }),
  });
  const reading = new PageReading(page, surface, opening, requests);
  const outdate = new OutdatePageTranslationUseCase({
    page,
    surface,
    opening,
    blocks,
    requests,
    reading,
    events,
  });

  requests.whenDrained((failure) => settlePage.execute({ failure }));
  subscribeReactions({ events, viewers, outdate });

  return {
    status: {
      state: () => page.state(),
      subscribe: (listen) => viewers.follow(listen),
      followPassages: (listen) =>
        events.subscribe(AwaitedPassagesChangedEvent, ({ payload }) => listen(payload.waiting)),
      leavesTextOut: () => blocks.leavesTextOut(),
      whenIdle: () => requests.whenIdle(),
    },
    toggle: new TogglePageTranslationUseCase(page, reading, events),
    retry: new RetryPageTranslationUseCase(page, reading, requests, events),
    retranslate: new RetranslatePageUseCase(page, opening, blocks, reading, events),
    translateMenus: new TranslateMenusUseCase(page, reading, requests, events),
    changeTarget: new ChangeTargetLanguageUseCase(page, surface, blocks, requests, events),
    changeView: new ChangePageViewUseCase(page, surface),
    outdate,
    close: new ClosePageUseCase(page, opening, reading, events),
    open: new OpenPageUseCase(opening),
    togglePassage: new TogglePassageUseCase({ page, surface, blocks, requests, reading, events }),
  };
}
