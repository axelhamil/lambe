import { ConsentGate } from "@lambe/access/application/services/consent-gate";
import { EventBus } from "@lambe/kernel/event-bus";
import { ReceiveSettingsUseCase } from "@lambe/settings/application/use-cases/receive-settings.use-case";
import { SettingsInUse } from "@lambe/settings/domain/settings-in-use/settings-in-use.aggregate";
import { SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { followPageSettings } from "../application/pages/follow-page-settings";
import type { ShownPage } from "../application/pages/ports/shown-page";
import { readQuickPanel } from "../application/pages/queries/read-quick-panel";
import { PageRequests } from "../application/pages/services/page-requests";
import { ModeChoice } from "../application/pages/sessions/mode-choice";
import { PageVisit } from "../application/pages/sessions/page-visit";
import { ActivatePageUseCase } from "../application/pages/use-cases/activate-page.use-case";
import { OpenQuickPanelUseCase } from "../application/pages/use-cases/open-quick-panel.use-case";
import { PlaceDotUseCase } from "../application/pages/use-cases/place-dot.use-case";
import { RetranslatePageUseCase } from "../application/pages/use-cases/retranslate-page.use-case";
import { TranslatePassageUseCase } from "../application/pages/use-cases/translate-passage.use-case";
import type { TranslateChosenTextUseCase } from "../application/selection/use-cases/translate-chosen-text.use-case";
import { followSettings } from "../infrastructure/chrome/follow-settings";
import { invalidateWhenOrphaned } from "../infrastructure/chrome/orphan-watch";
import { pageProse } from "../infrastructure/dom/page-prose";
import { askShortcut, saveSetting, tellWorker } from "../infrastructure/messaging/ask-worker";
import { tabMessageSchema } from "../infrastructure/messaging/tab-messages";
import type { PageControl } from "../presentation/pages/dot/page-control";
import { type PassageHold, watchPassageHold } from "../presentation/pages/passage/passage-hold";
import { catalogUiText } from "../presentation/shell/i18n/ui-text";
import { pageGroundAt } from "../presentation/shell/page/page-ground";
import { currentRules } from "./adapters/access-rules";
import { settingsScreen } from "./adapters/settings-screen";
import { type PageParts, shownPage } from "./adapters/shown-page";
import { buildPageControl } from "./page/page-control";
import { buildPage, pageDetector } from "./page/page-parts";
import { quickPanelActions } from "./page/quick-panel-actions";
import { run } from "./page/run";
import { selectionTranslator } from "./selection";

interface PageApp {
  parts: Promise<PageParts>;
  page: Promise<ShownPage>;
  store: SettingsStore;
  events: EventBus;
  receiveSettings: ReceiveSettingsUseCase;
  visit: PageVisit;
  requests: PageRequests;
}

function buildApp(ctx: ContentScriptContext): PageApp {
  const store = new SettingsStore(chrome.storage.local, chrome.i18n.getUILanguage());
  const events = new EventBus();
  const settingsInUse = new SettingsInUse();
  const parts = buildPage(store, events);
  const page = parts.then(shownPage);
  const visit = new PageVisit(location.origin, settingsInUse);
  const requests = new PageRequests({
    visit,
    page,
    consent: new ConsentGate(currentRules(store)),
    settings: settingsScreen(ctx.signal),
  });

  return {
    parts,
    page,
    store,
    events,
    receiveSettings: new ReceiveSettingsUseCase(settingsInUse, events),
    visit,
    requests,
  };
}

function translateHeldPassages(
  { signal }: ContentScriptContext,
  { page, requests }: PageApp,
): PassageHold {
  const translatePassage = new TranslatePassageUseCase(requests, page);

  return watchPassageHold(
    (point) => run(translatePassage.execute(point), "Lambë could not translate the passage."),
    signal,
  );
}

function pageSelection(
  ctx: ContentScriptContext,
  { parts, store, visit }: PageApp,
): TranslateChosenTextUseCase {
  return selectionTranslator(ctx, {
    settings: store,
    detector: pageDetector,
    readPage: async () => {
      const { surface } = await parts;

      return {
        brief: surface.readBrief(),
        seen: () => pageProse((node) => surface.siteTextOf(node)),
      };
    },
    targetOr: (target) => visit.targetOr(target),
    openSettings: () => settingsScreen(ctx.signal).open(),
  });
}

async function mountDot(
  ctx: ContentScriptContext,
  app: PageApp,
  passageHold: PassageHold,
): Promise<PageControl> {
  const { events, visit, requests } = app;
  const parts = await app.parts;
  const page = await app.page;
  const choice = new ModeChoice(() => control.refresh());
  const placeDot = new PlaceDotUseCase(saveSetting);
  const retranslate = new RetranslatePageUseCase(requests);
  const openPanel = new OpenQuickPanelUseCase({
    visit,
    choice,
    page,
    detector: pageDetector,
    refresh: () => control.refresh(),
  });
  const control = await buildPageControl(
    ctx,
    parts,
    {
      actions: quickPanelActions(ctx, { visit, requests, choice }),
      panel: () => readQuickPanel(visit, choice, page),
      onOpen: () => run(openPanel.execute(), "Lambë could not read the language of the page."),
      onReach: () => tellWorker({ type: "lambe/warm-up" }),
      onRetranslate: () => run(retranslate.execute(), "Lambë could not translate the page again."),
      onPlace: (dotPlace) => void placeDot.execute(dotPlace),
      groundAt: pageGroundAt,
      text: catalogUiText,
    },
    () => visit.asked(),
  );

  followPageSettings({
    events,
    visit,
    choice,
    requests,
    page,
    dot: control,
    passageHold,
    declaredLanguage: () => document.documentElement.lang,
    shortcut: askShortcut,
    run: (reaction) => run(reaction, "Lambë could not follow its settings."),
  });
  ctx.onInvalidated(
    await followSettings(app.store, (settings) => app.receiveSettings.execute(settings)),
  );

  return control;
}

function answerTabMessages(
  { visit, requests }: PageApp,
  dot: Promise<PageControl>,
  translateSelection: TranslateChosenTextUseCase,
): void {
  const activatePage = new ActivatePageUseCase({ visit, requests, dot });

  chrome.runtime.onMessage.addListener((message) => {
    const request = tabMessageSchema.safeParse(message);

    if (!request.success) return false;

    if (request.data.type === "lambe/translate-selection")
      run(
        translateSelection.execute(request.data.text),
        "Lambë could not translate the selection.",
      );
    else run(activatePage.execute(), "Lambë could not toggle the page.");

    return false;
  });
}

function givePageBackAtTheEnd(ctx: ContentScriptContext, { parts }: PageApp): void {
  ctx.onInvalidated(() =>
    run(
      parts.then(({ page }) => page.close.execute()),
      "Lambë could not give the page back.",
    ),
  );
}

export function startContent(ctx: ContentScriptContext): void {
  invalidateWhenOrphaned(ctx);

  const app = buildApp(ctx);
  const passageHold = translateHeldPassages(ctx, app);
  const translateSelection = pageSelection(ctx, app);
  const dot = mountDot(ctx, app, passageHold);

  answerTabMessages(app, dot, translateSelection);
  givePageBackAtTheEnd(ctx, app);
  run(dot, "Lambë could not follow its settings.");
}
