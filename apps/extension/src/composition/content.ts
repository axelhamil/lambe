import { Option } from "@lambe/kernel/option";
import { PageTranslationService } from "@lambe/translation/application/page-translation.service";
import { isShowingTranslation } from "@lambe/translation/application/view-state";
import { BlockId } from "@lambe/translation/domain/block/value-objects/block-id.vo";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { DomPageSurface } from "@lambe/translation/infrastructure/dom/dom-page-surface";
import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { createShadowRootUi } from "wxt/utils/content-script-ui/shadow-root";
import { runWithConsent } from "../activation/consent-gate";
import { ChromeLanguageDetector } from "../adapters/chrome/chrome-language-detector";
import { PortBatchTranslator } from "../adapters/chrome/port-batch-translator";
import paletteCss from "../brand/palette.css?raw";
import { loadRuntimeConfig } from "../config/runtime-config";
import dotCss from "../dot/dot.css?raw";
import dotFaceCss from "../dot/dot-face.css?raw";
import { mountPageControl, type PageControl, type PageControlDeps } from "../dot/page-control";
import { pageGroundAt } from "../dot/page-ground";
import type { QuickPanelActions } from "../dot/quick-panel-state";
import { catalogUiText } from "../i18n/ui-text";
import type { AutoTranslateMessage } from "../messaging/auto-translate.contract";
import { connectWorker } from "../messaging/connect-worker";
import {
  INSTALLED_MODELS_MESSAGE,
  installedModelsReplySchema,
} from "../messaging/installed-models.contract";
import type { OpenOptionsMessage } from "../messaging/open-options.contract";
import { SHORTCUT_MESSAGE, shortcutReplySchema } from "../messaging/shortcut.contract";
import { toggleMessageSchema } from "../messaging/toggle.contract";
import { translateSelectionMessageSchema } from "../messaging/translate-selection.contract";
import { WARM_UP_MESSAGE } from "../messaging/warm-up.contract";
import { type Point, watchPassageHold } from "../passage/passage-hold";
import { mountPassageMarks } from "../passage/passage-marks";
import passageMarksCss from "../passage/passage-marks.css?raw";
import { copyText } from "../selection/copy-text";
import type { DotPlace } from "../settings/dot-place";
import { SettingsStore } from "../settings/settings-store";
import { createModeSwitch } from "./mode-switch";
import { invalidateWhenOrphaned } from "./orphan-watch";
import { pageLanguageOf } from "./page-language";
import { pageProse } from "./page-prose";
import { dotVisible, followPageRules, type PageRules, pageNeedsTranslation } from "./page-rules";
import { selectionTranslator } from "./selection";
import { siteActions } from "./site-actions";

function blockIds(): () => BlockId {
  let next = 0;

  return () => {
    next += 1;

    return BlockId.create(`lambe-${next}`).getValue();
  };
}

const pageDetector = new ChromeLanguageDetector((text) => chrome.i18n.detectLanguage(text));

interface ContentApp {
  page: PageTranslationService;
  surface: DomPageSurface;
  translator: PortBatchTranslator;
}

async function buildApp(store: SettingsStore): Promise<ContentApp> {
  const config = await loadRuntimeConfig(store);
  const translator = new PortBatchTranslator(connectWorker);
  const surface = new DomPageSurface({ doc: document, window, ids: blockIds() });
  const service = new PageTranslationService({
    surface,
    translator,
    capacity: translator,
    detector: pageDetector,
    target: config.target,
    maxConcurrency: config.provider.concurrency,
    maxSegmentsPerRequest: config.maxSegmentsPerRequest,
    firstRequestSegments: config.firstRequestSegments,
  });

  service.subscribe((state) => {
    if (state.kind === "error") console.warn(`Lambë: ${state.error.message}`);

    if (state.kind === "original") translator.close();
  });

  return { page: service, surface, translator };
}

interface MountedControl {
  control: PageControl;
  unsubscribe(): void;
}

type AppAction = (app: ContentApp) => Promise<void>;

async function pageControl(
  ctx: ContentScriptContext,
  { page, surface }: ContentApp,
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
        page.subscribe((state) => control.render(state, asked())),
        page.followPassages((waiting) => marks.show(waiting)),
        marks.destroy,
      ];

      control.render(page.state(), asked());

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

async function askShortcut(): Promise<string> {
  const reply: unknown = await chrome.runtime.sendMessage(SHORTCUT_MESSAGE);

  return shortcutReplySchema.catch("").parse(reply);
}

async function askInstalledModels(): Promise<string[] | undefined> {
  const reply: unknown = await chrome.runtime.sendMessage(INSTALLED_MODELS_MESSAGE);

  return installedModelsReplySchema.catch({}).parse(reply).models;
}

export function startContent(ctx: ContentScriptContext): void {
  invalidateWhenOrphaned(ctx);

  const store = new SettingsStore(chrome.storage.local, chrome.i18n.getUILanguage());
  const app = buildApp(store);
  let touched = false;
  let asked = false;
  let refresh = (): void => undefined;
  const run = (action: AppAction, failure: string): void => {
    void app.then(action).catch((cause: unknown) => console.error(failure, cause));
  };
  const translating =
    (action: AppAction): AppAction =>
    (content) => {
      content.translator.warmUp();

      return action(content);
    };
  const toggle = (): void => {
    touched = true;
    run(
      translating(({ page }) => page.toggle()),
      "Lambë could not toggle the page.",
    );
  };
  const showTranslation = (): void =>
    run(async ({ page }) => {
      if (!isShowingTranslation(page.state())) toggle();
    }, "Lambë could not show the translation.");
  const retranslate = (): void => {
    touched = true;
    run(
      translating(({ page }) => page.retranslate()),
      "Lambë could not translate the page again.",
    );
  };
  const translateMenus = (): void => {
    touched = true;
    run(
      translating(({ page }) => page.translateMenus()),
      "Lambë could not translate the menus of the page.",
    );
  };
  const retry = (): void =>
    run(async ({ page, translator }) => {
      if (page.state().kind === "original") return;

      translator.warmUp();
      await page.retry();
    }, "Lambë could not retry the page.");
  const retryAsked = (): void => {
    asked = true;
    retry();
  };
  let pageTarget = Option.none<LanguageCode>();
  const translateWith = (language: LanguageCode): void => {
    touched = true;
    pageTarget = Option.some(language);
    run(
      translating(async ({ page }) => {
        page.retarget(language);

        if (isShowingTranslation(page.state())) return;

        await page.toggle();
      }),
      "Lambë could not translate the page to this language.",
    );
  };
  const sendToWorker = (message: OpenOptionsMessage | AutoTranslateMessage): void => {
    void chrome.runtime.sendMessage(message).catch((cause: unknown) => {
      console.error("Lambë could not reach its worker.", cause);
    });
  };
  const openSettings = (): void => {
    window.addEventListener("focus", retry, { once: true, signal: ctx.signal });
    sendToWorker({ type: "lambe/open-options" });
  };
  const savePlace = (dotPlace: DotPlace): void => {
    void store
      .update((current) => ({ ...current, dotPlace }))
      .then((saved) => {
        if (saved.isFailure) console.warn("Lambë could not keep the place.", saved.getError().code);
      })
      .catch((cause: unknown) => console.error("Lambë could not keep the place.", cause));
  };
  const loadModelEarly = (): void => {
    void chrome.runtime.sendMessage(WARM_UP_MESSAGE).catch((cause: unknown) => {
      console.warn("Lambë could not load the model early.", cause);
    });
  };
  const withConsent = (action: () => void): void => {
    asked = true;
    void runWithConsent(store, action, () => sendToWorker({ type: "lambe/open-options" })).catch(
      (cause: unknown) => console.error("Lambë could not read its settings.", cause),
    );
  };
  const translatePassage = (point: Point): void =>
    run(async ({ page, surface, translator }) => {
      await page.openPage();

      const passage = surface.passageAt(point).toUndefined();

      if (passage === undefined) return;

      translator.warmUp();
      page.togglePassage(passage);
    }, "Lambë could not translate the passage.");
  const hold = watchPassageHold((point) => withConsent(() => translatePassage(point)), ctx.signal);
  const translateSelection = selectionTranslator(ctx, {
    store,
    detector: pageDetector,
    readPage: async () => {
      const { surface } = await app;

      return {
        brief: surface.readBrief(),
        seen: () => pageProse((node) => surface.siteTextOf(node)),
      };
    },
    targetOr: (target) => pageTarget.unwrapOr(target),
    openSettings: () => sendToWorker({ type: "lambe/open-options" }),
  });
  const follow: AppAction = async (content) => {
    const { page, surface } = content;
    let pageLanguage = Option.none<LanguageCode>();
    let latest: Option<PageRules> = Option.none();
    let hiding = false;
    const site = siteActions({
      origin: location.origin,
      settings: store,
      translateWith: (language) => withConsent(() => translateWith(language)),
      sendToWorker,
    });
    const modes = createModeSwitch({
      installedModels: askInstalledModels,
      currentModel: () => latest.unwrap().model.model,
      save: site.useModel,
      changed: () => control.refresh(),
    });
    const actions: QuickPanelActions = {
      ...site,
      toggleView: () => withConsent(toggle),
      chooseView: (view) => withConsent(() => void site.useView(view).then(showTranslation)),
      chooseMode: (mode) =>
        void modes
          .choose(mode)
          .catch((cause: unknown) => console.error("Lambë could not change its mode.", cause)),
      copy: copyText,
      hideOnSite() {
        hiding = true;
        site.hideOnSite();
      },
      retry: retryAsked,
      translateMenus: () => withConsent(translateMenus),
      openSettings,
    };
    const panel: PageControlDeps["panel"] = () => {
      const rules = latest.unwrap();

      return {
        pageLanguage,
        target: pageTarget.unwrapOr(rules.target),
        languages: rules.languages,
        model: rules.model,
        mode: modes.view(),
        menusLeftOut: page.leavesTextOut(),
        autoTranslate: rules.siteRule.autoTranslate,
        offersBilingual: rules.offersBilingual,
        pageView: rules.pageView,
      };
    };
    const readPageLanguage: AppAction = async () => {
      pageLanguage = await pageLanguageOf(surface, pageDetector);
      control.refresh();
    };
    const control = await pageControl(
      ctx,
      content,
      {
        actions,
        panel,
        onOpen: () => {
          modes.forgetMissing();
          run(readPageLanguage, "Lambë could not read the language of the page.");
        },
        onReach: loadModelEarly,
        onRetranslate: () => withConsent(retranslate),
        onPlace: savePlace,
        groundAt: pageGroundAt,
        text: catalogUiText,
      },
      () => asked,
    );
    const remindShortcut = (): void => {
      void askShortcut()
        .then((shortcut) => control.remindShortcut(shortcut))
        .catch((cause: unknown) => console.error("Lambë could not read its shortcut.", cause));
    };
    const apply = (rules: PageRules): void => {
      const target = pageTarget.unwrapOr(rules.target);
      const glossaryChanged = latest
        .filter((previous) => previous.glossaryIdIn(target) !== rules.glossaryIdIn(target))
        .isSome();

      latest = Option.some(rules);
      page.retarget(target);
      page.pair(rules.pageView === "bilingual");
      control.place(rules.dotPlace);
      hold.follow(rules.passageKey);
      control.show(dotVisible(rules, touched));

      if (modes.settle(rules.model.model) || glossaryChanged)
        run(async ({ page, translator }) => {
          if (isShowingTranslation(page.state())) translator.warmUp();

          page.outdate();
        }, "Lambë could not translate the page with the new settings.");

      control.refresh();

      if (hiding && rules.hideBubble) {
        hiding = false;
        remindShortcut();
      }

      if (touched || !pageNeedsTranslation(rules, document.documentElement.lang)) return;

      toggle();
    };

    refresh = () => latest.map(apply);
    ctx.onInvalidated(await followPageRules(store, location.origin, apply));
  };

  chrome.runtime.onMessage.addListener((message) => {
    const selection = translateSelectionMessageSchema.safeParse(message);

    if (selection.success)
      void translateSelection(selection.data.text).catch((cause: unknown) =>
        console.error("Lambë could not translate the selection.", cause),
      );

    if (!toggleMessageSchema.safeParse(message).success) return false;

    asked = true;
    toggle();
    refresh();

    return false;
  });

  ctx.onInvalidated(() =>
    run(async ({ page }) => page.close(), "Lambë could not give the page back."),
  );
  run(follow, "Lambë could not follow its settings.");
}
