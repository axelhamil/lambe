import { ConsentGate } from "@lambe/access/application/services/consent-gate";
import { PortBatchTranslator } from "@lambe/batches/infrastructure/messaging/port-batch-translator";
import { Option } from "@lambe/kernel/option";
import { PageTranslationService } from "@lambe/pages/application/sessions/page-translation.service";
import { DomPageSurface } from "@lambe/pages/infrastructure/dom/surface/dom-page-surface";
import { SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { isShowingTranslation } from "@lambe/translation/application/view-state";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import { ChromeLanguageDetector } from "@lambe/translation/infrastructure/chrome/chrome-language-detector";
import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { createShadowRootUi } from "wxt/utils/content-script-ui/shadow-root";
import { pageLanguageOf } from "../application/pages/page-language";
import {
  dotVisible,
  followPageRules,
  type PageRules,
  pageNeedsTranslation,
} from "../application/pages/page-rules";
import { createModeSwitch } from "../application/pages/use-cases/choose-mode.use-case";
import { loadRuntimeConfig } from "../application/runtime-config";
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
import { type Point, watchPassageHold } from "../presentation/pages/passage/passage-hold";
import { mountPassageMarks } from "../presentation/pages/passage/passage-marks";
import passageMarksCss from "../presentation/pages/passage/passage-marks.css?raw";
import type { QuickPanelActions } from "../presentation/pages/quick-panel/quick-panel-state";
import dotFaceCss from "../presentation/shell/brand/dot-face.css?raw";
import paletteCss from "../presentation/shell/brand/palette.css?raw";
import { catalogUiText } from "../presentation/shell/i18n/ui-text";
import { pageGroundAt } from "../presentation/shell/page/page-ground";
import { currentRules } from "./adapters/access-rules";
import { selectionTranslator } from "./selection";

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

export function startContent(ctx: ContentScriptContext): void {
  invalidateWhenOrphaned(ctx);

  const store = new SettingsStore(chrome.storage.local, chrome.i18n.getUILanguage());
  const consent = new ConsentGate(currentRules(store));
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
  const openSettings = (): void => {
    window.addEventListener("focus", retry, { once: true, signal: ctx.signal });
    tellWorker({ type: "lambe/open-options" });
  };
  const withConsent = (action: () => void): void => {
    asked = true;
    void consent
      .pass(action, () => tellWorker({ type: "lambe/open-options" }))
      .catch((cause: unknown) => console.error("Lambë could not read its settings.", cause));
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
    openSettings: () => tellWorker({ type: "lambe/open-options" }),
  });
  const follow: AppAction = async (content) => {
    const { page, surface } = content;
    const { origin } = location;
    let pageLanguage = Option.none<LanguageCode>();
    let latest: Option<PageRules> = Option.none();
    let hiding = false;
    const modes = createModeSwitch({
      installedModels: askInstalledModels,
      currentModel: () => latest.unwrap().model.model,
      save: (model) => saveSetting({ kind: "model", model }),
      changed: () => control.refresh(),
    });
    const actions: QuickPanelActions = {
      toggleView: () => withConsent(toggle),
      chooseView: (view) =>
        withConsent(
          () => void saveSetting({ kind: "page-view", pageView: view }).then(showTranslation),
        ),
      translateTo(language) {
        withConsent(() => translateWith(language));
        void saveSetting({ kind: "recent-target", language: language.value });
      },
      chooseLanguage: () => tellWorker({ type: "lambe/open-options", section: "translation" }),
      autoTranslateSite(on) {
        if (on) tellWorker({ type: "lambe/auto-translate", origin });
        else void saveSetting({ kind: "site-rule", origin, rule: { autoTranslate: false } });
      },
      chooseMode: (mode) =>
        void modes
          .choose(mode)
          .catch((cause: unknown) => console.error("Lambë could not change its mode.", cause)),
      copy: copyText,
      hideOnSite() {
        hiding = true;
        void saveSetting({ kind: "site-rule", origin, rule: { hideBubble: true } });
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
        onReach: () => tellWorker({ type: "lambe/warm-up" }),
        onRetranslate: () => withConsent(retranslate),
        onPlace: (dotPlace) => void saveSetting({ kind: "dot-place", dotPlace }),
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
    ctx.onInvalidated(await followPageRules(store, origin, apply));
  };

  chrome.runtime.onMessage.addListener((message) => {
    const request = tabMessageSchema.safeParse(message);

    if (!request.success) return false;

    if (request.data.type === "lambe/translate-selection") {
      void translateSelection(request.data.text).catch((cause: unknown) =>
        console.error("Lambë could not translate the selection.", cause),
      );

      return false;
    }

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
