import { ConsentGate } from "@lambe/access/application/services/consent-gate";
import { PortBatchTranslator } from "@lambe/batches/infrastructure/messaging/port-batch-translator";
import { EventBus } from "@lambe/kernel/event-bus";
import { createPageTranslation } from "@lambe/pages/application/page-translation";
import { DomPageSurface } from "@lambe/pages/infrastructure/dom/surface/dom-page-surface";
import { ReceiveSettingsUseCase } from "@lambe/settings/application/use-cases/receive-settings.use-case";
import { SettingsInUse } from "@lambe/settings/domain/settings-in-use/settings-in-use.aggregate";
import { SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import { ChromeLanguageDetector } from "@lambe/translation/infrastructure/chrome/chrome-language-detector";
import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { createShadowRootUi } from "wxt/utils/content-script-ui/shadow-root";
import { followPageSettings } from "../application/pages/follow-page-settings";
import type { ShownPage } from "../application/pages/ports/shown-page";
import { readQuickPanel } from "../application/pages/queries/read-quick-panel";
import { PageRequests } from "../application/pages/services/page-requests";
import { ModeChoice } from "../application/pages/sessions/mode-choice";
import { PageVisit } from "../application/pages/sessions/page-visit";
import { ActivatePageUseCase } from "../application/pages/use-cases/activate-page.use-case";
import { ChooseModeUseCase } from "../application/pages/use-cases/choose-mode.use-case";
import { ChoosePageViewUseCase } from "../application/pages/use-cases/choose-page-view.use-case";
import { HideDotUseCase } from "../application/pages/use-cases/hide-dot.use-case";
import { OpenQuickPanelUseCase } from "../application/pages/use-cases/open-quick-panel.use-case";
import { PlaceDotUseCase } from "../application/pages/use-cases/place-dot.use-case";
import { RetranslatePageUseCase } from "../application/pages/use-cases/retranslate-page.use-case";
import { RetryPageUseCase } from "../application/pages/use-cases/retry-page.use-case";
import { SwitchSiteTranslationUseCase } from "../application/pages/use-cases/switch-site-translation.use-case";
import { TogglePageUseCase } from "../application/pages/use-cases/toggle-page.use-case";
import { TranslatePageMenusUseCase } from "../application/pages/use-cases/translate-page-menus.use-case";
import { TranslatePageToUseCase } from "../application/pages/use-cases/translate-page-to.use-case";
import { TranslatePassageUseCase } from "../application/pages/use-cases/translate-passage.use-case";
import { loadRuntimeConfig } from "../application/runtime-config";
import { FixSettingsUseCase } from "../application/settings/use-cases/fix-settings.use-case";
import { followSettings } from "../infrastructure/chrome/follow-settings";
import { invalidateWhenOrphaned } from "../infrastructure/chrome/orphan-watch";
import { copyText } from "../infrastructure/dom/copy-text";
import { pageProse } from "../infrastructure/dom/page-prose";
import {
  askInstalledModels,
  askShortcut,
  saveSetting,
  tellWorker,
} from "../infrastructure/messaging/ask-worker";
import { connectWorker } from "../infrastructure/messaging/connect-worker";
import { tabMessageSchema } from "../infrastructure/messaging/tab-messages";
import dotCss from "../presentation/pages/dot/dot.css?raw";
import {
  mountPageControl,
  type PageControl,
  type PageControlDeps,
} from "../presentation/pages/dot/page-control";
import { type PassageHold, watchPassageHold } from "../presentation/pages/passage/passage-hold";
import { mountPassageMarks } from "../presentation/pages/passage/passage-marks";
import passageMarksCss from "../presentation/pages/passage/passage-marks.css?raw";
import type { QuickPanelActions } from "../presentation/pages/quick-panel/quick-panel-state";
import dotFaceCss from "../presentation/shell/brand/dot-face.css?raw";
import paletteCss from "../presentation/shell/brand/palette.css?raw";
import { catalogUiText } from "../presentation/shell/i18n/ui-text";
import { pageGroundAt } from "../presentation/shell/page/page-ground";
import { currentRules } from "./adapters/access-rules";
import { settingsScreen } from "./adapters/settings-screen";
import { type PageParts, shownPage } from "./adapters/shown-page";
import { selectionTranslator } from "./selection";

function blockIds(): () => BlockId {
  let next = 0;

  return () => {
    next += 1;

    return BlockId.create(`lambe-${next}`).getValue();
  };
}

const pageDetector = new ChromeLanguageDetector((text) => chrome.i18n.detectLanguage(text));

async function buildApp(store: SettingsStore, events: EventBus): Promise<PageParts> {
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

interface MountedControl {
  control: PageControl;
  unsubscribe(): void;
}

async function pageControl(
  ctx: ContentScriptContext,
  { page, surface }: PageParts,
  deps: PageControlDeps,
  asked: () => boolean,
): Promise<PageControl> {
  const ui = await createShadowRootUi<MountedControl>(ctx, {
    name: "lambe-dot",
    css: [paletteCss, dotFaceCss, dotCss, passageMarksCss].join("\n"),
    mode: "open",
    position: "inline",
    anchor: () => document.documentElement,
    onMount: (_container, shadow) => {
      const control = mountPageControl(shadow, deps);
      const marks = mountPassageMarks(shadow, {
        boxOf: (id) => surface.boxOf(id),
        groundAt: deps.groundAt,
      });
      const stops = [
        page.status.subscribe((state) => control.render(state, asked())),
        page.status.followPassages((waiting) => marks.show(waiting)),
        marks.destroy,
      ];

      control.render(page.status.state(), asked());

      return { control, unsubscribe: () => stops.forEach((stop) => void stop()) };
    },
    onRemove: (mounted) => {
      mounted?.unsubscribe();
      mounted?.control.destroy();
    },
  });

  ui.mount();

  if (ui.mounted === undefined) throw new Error("The page control did not mount.");

  return ui.mounted.control;
}

function run(action: Promise<unknown>, failure: string): void {
  void action.catch((cause: unknown) => console.error(failure, cause));
}

interface PageApp {
  parts: Promise<PageParts>;
  page: Promise<ShownPage>;
  store: SettingsStore;
  events: EventBus;
  receiveSettings: ReceiveSettingsUseCase;
  visit: PageVisit;
  requests: PageRequests;
  hold: PassageHold;
}

function quickPanelActions(
  ctx: ContentScriptContext,
  { visit, requests }: PageApp,
  choice: ModeChoice,
): QuickPanelActions {
  const { origin } = location;
  const save = saveSetting;
  const togglePage = new TogglePageUseCase(requests);
  const chooseView = new ChoosePageViewUseCase(requests, save);
  const translateTo = new TranslatePageToUseCase({ visit, requests, save });
  const translateMenus = new TranslatePageMenusUseCase(requests);
  const retryPage = new RetryPageUseCase(visit, requests);
  const hideDot = new HideDotUseCase({ origin, visit, save });
  const fixSettings = new FixSettingsUseCase(settingsScreen(ctx.signal), () =>
    run(requests.retry(), "Lambë could not retry the page."),
  );
  const switchSite = new SwitchSiteTranslationUseCase({
    origin,
    save,
    allowSite: (site) => tellWorker({ type: "lambe/auto-translate", origin: site }),
  });
  const chooseMode = new ChooseModeUseCase({
    choice,
    save,
    installedModels: askInstalledModels,
    currentModel: () => visit.rules().unwrap().model.model,
  });

  return {
    toggleView: () => run(togglePage.execute(), "Lambë could not toggle the page."),
    chooseView: (view) => run(chooseView.execute(view), "Lambë could not show the translation."),
    translateTo: (language) =>
      run(
        translateTo.execute(language.value),
        "Lambë could not translate the page to this language.",
      ),
    chooseLanguage: () => tellWorker({ type: "lambe/open-options", section: "translation" }),
    autoTranslateSite: (on) =>
      run(switchSite.execute(on), "Lambë could not change the rule of the site."),
    chooseMode: (mode) => run(chooseMode.execute(mode), "Lambë could not change its mode."),
    copy: copyText,
    hideOnSite: () => run(hideDot.execute(), "Lambë could not hide its dot."),
    retry: () => run(retryPage.execute(), "Lambë could not retry the page."),
    translateMenus: () =>
      run(translateMenus.execute(), "Lambë could not translate the menus of the page."),
    openSettings: () => fixSettings.execute(),
  };
}

async function mountDot(ctx: ContentScriptContext, app: PageApp): Promise<PageControl> {
  const { visit, requests } = app;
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
  const control = await pageControl(
    ctx,
    parts,
    {
      actions: quickPanelActions(ctx, app, choice),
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
    events: app.events,
    visit,
    choice,
    requests,
    page,
    dot: control,
    passageHold: app.hold,
    declaredLanguage: () => document.documentElement.lang,
    shortcut: askShortcut,
    run: (reaction) => run(reaction, "Lambë could not follow its settings."),
  });
  ctx.onInvalidated(
    await followSettings(app.store, (settings) => app.receiveSettings.execute(settings)),
  );

  return control;
}

export function startContent(ctx: ContentScriptContext): void {
  invalidateWhenOrphaned(ctx);

  const store = new SettingsStore(chrome.storage.local, chrome.i18n.getUILanguage());
  const events = new EventBus();
  const parts = buildApp(store, events);
  const page = parts.then(shownPage);
  const settingsInUse = new SettingsInUse();
  const receiveSettings = new ReceiveSettingsUseCase(settingsInUse, events);
  const visit = new PageVisit(location.origin, settingsInUse);
  const settings = settingsScreen(ctx.signal);
  const consent = new ConsentGate(currentRules(store));
  const requests = new PageRequests({ visit, page, consent, settings });
  const translatePassage = new TranslatePassageUseCase(requests, page);
  const hold = watchPassageHold(
    (point) => run(translatePassage.execute(point), "Lambë could not translate the passage."),
    ctx.signal,
  );
  const translateSelection = selectionTranslator(ctx, {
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
    openSettings: () => settings.open(),
  });
  const dot = mountDot(ctx, {
    parts,
    page,
    store,
    events,
    receiveSettings,
    visit,
    requests,
    hold,
  });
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

  ctx.onInvalidated(() =>
    run(
      parts.then(({ page }) => page.close.execute()),
      "Lambë could not give the page back.",
    ),
  );
  run(dot, "Lambë could not follow its settings.");
}
