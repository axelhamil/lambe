import { PortBatchTranslator } from "@lambe/batches/infrastructure/messaging/port-batch-translator";
import { EventBus } from "@lambe/kernel/event-bus";
import { Option } from "@lambe/kernel/option";
import {
  createPageTranslation,
  type PageTranslation,
} from "@lambe/pages/application/page-translation";
import { DomPageSurface } from "@lambe/pages/infrastructure/dom/surface/dom-page-surface";
import { isShowingTranslation } from "@lambe/translation/application/view-state";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import { ChromeLanguageDetector } from "@lambe/translation/infrastructure/chrome/chrome-language-detector";
import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { createShadowRootUi } from "wxt/utils/content-script-ui/shadow-root";
import { runWithConsent } from "../activation/consent-gate";
import paletteCss from "../brand/palette.css?raw";
import { loadRuntimeConfig } from "../config/runtime-config";
import dotCss from "../dot/dot.css?raw";
import dotFaceCss from "../dot/dot-face.css?raw";
import { mountPageControl, type PageControl, type PageControlDeps } from "../dot/page-control";
import { pageGroundAt } from "../dot/page-ground";
import type { QuickPanelActions } from "../dot/quick-panel-state";
import { catalogUiText } from "../i18n/ui-text";
import { askInstalledModels, askShortcut, saveSetting, tellWorker } from "../messaging/ask-worker";
import { connectWorker } from "../messaging/connect-worker";
import { tabMessageSchema } from "../messaging/tab-messages";
import { type Point, watchPassageHold } from "../passage/passage-hold";
import { mountPassageMarks } from "../passage/passage-marks";
import passageMarksCss from "../passage/passage-marks.css?raw";
import { copyText } from "../selection/copy-text";
import { SettingsStore } from "../settings/settings-store";
import { createModeSwitch } from "./mode-switch";
import { invalidateWhenOrphaned } from "./orphan-watch";
import { pageLanguageOf } from "./page-language";
import { pageProse } from "./page-prose";
import { dotVisible, followPageRules, type PageRules, pageNeedsTranslation } from "./page-rules";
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
  page: PageTranslation;
  surface: DomPageSurface;
  translator: PortBatchTranslator;
}

async function buildApp(store: SettingsStore): Promise<ContentApp> {
  const config = await loadRuntimeConfig(store);
  const translator = new PortBatchTranslator(connectWorker);
  const surface = new DomPageSurface({ doc: document, window, ids: blockIds() });
  const page = createPageTranslation({
    surface,
    translator,
    capacity: translator,
    detector: pageDetector,
    target: config.target,
    events: new EventBus(),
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
      translating(({ page }) => page.toggle.execute()),
      "Lambë could not toggle the page.",
    );
  };
  const showTranslation = (): void =>
    run(async ({ page }) => {
      if (!isShowingTranslation(page.status.state())) toggle();
    }, "Lambë could not show the translation.");
  const retranslate = (): void => {
    touched = true;
    run(
      translating(({ page }) => page.retranslate.execute()),
      "Lambë could not translate the page again.",
    );
  };
  const translateMenus = (): void => {
    touched = true;
    run(
      translating(({ page }) => page.translateMenus.execute()),
      "Lambë could not translate the menus of the page.",
    );
  };
  const retry = (): void =>
    run(async ({ page, translator }) => {
      if (page.status.state().kind === "original") return;

      translator.warmUp();
      await page.retry.execute();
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
        page.changeTarget.execute({ target: language.value });

        if (isShowingTranslation(page.status.state())) return;

        await page.toggle.execute();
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
    void runWithConsent(store, action, () => tellWorker({ type: "lambe/open-options" })).catch(
      (cause: unknown) => console.error("Lambë could not read its settings.", cause),
    );
  };
  const translatePassage = (point: Point): void =>
    run(async ({ page, surface, translator }) => {
      await page.open.execute();

      const passage = surface.passageAt(point).toUndefined();

      if (passage === undefined) return;

      translator.warmUp();
      page.togglePassage.execute({ passageId: passage.value });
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
        menusLeftOut: page.status.leavesTextOut(),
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
      page.changeTarget.execute({ target: target.value });
      page.changeView.execute({ bilingual: rules.pageView === "bilingual" });
      control.place(rules.dotPlace);
      hold.follow(rules.passageKey);
      control.show(dotVisible(rules, touched));

      if (modes.settle(rules.model.model) || glossaryChanged)
        run(async ({ page, translator }) => {
          if (isShowingTranslation(page.status.state())) translator.warmUp();

          page.outdate.execute();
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
    run(async ({ page }) => page.close.execute(), "Lambë could not give the page back."),
  );
  run(follow, "Lambë could not follow its settings.");
}
