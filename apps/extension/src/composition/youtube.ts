import { CaptionTranslationService } from "@lambe/translation/application/caption-translation.service";
import { YoutubePlayerSurface } from "@lambe/translation/infrastructure/youtube/youtube-player-surface";
import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { PortBatchTranslator } from "../adapters/chrome/port-batch-translator";
import { loadRuntimeConfig, toRuntimeConfig } from "../config/runtime-config";
import { catalogUiText } from "../i18n/ui-text";
import { createLogger, debugSetting } from "../logging/logger";
import { connectWorker } from "../messaging/connect-worker";
import type { OpenOptionsMessage } from "../messaging/open-options.contract";
import type { CaptionPlace, CaptionStyle } from "../settings/caption-style";
import { SettingsStore } from "../settings/settings-store";
import { type CaptionOverlay, mountCaptionOverlay } from "../youtube/caption-overlay";
import { type CaptionPanel, mountCaptionPanel } from "../youtube/caption-panel";
import { type FailureNotice, mountFailureNotice } from "../youtube/failure-notice";
import { mountPlayerButton, type PlayerButton } from "../youtube/player-button";
import { listenSentenceKeys } from "../youtube/sentence-keys";
import { followSettings } from "./follow-settings";
import { invalidateWhenOrphaned } from "./orphan-watch";

interface YoutubeApp {
  captions: CaptionTranslationService;
  translator: PortBatchTranslator;
  overlay: CaptionOverlay;
  restyle(change: Partial<CaptionStyle>): Promise<void>;
  release(): void;
}

interface PlayerUi {
  button: PlayerButton;
  notice: FailureNotice;
  panel: CaptionPanel;
}

async function buildApp(
  { button, notice, panel }: PlayerUi,
  onMove: (place: CaptionPlace | undefined) => void,
): Promise<YoutubeApp> {
  const store = new SettingsStore(chrome.storage.local, chrome.i18n.getUILanguage());
  const config = await loadRuntimeConfig(store);
  const translator = new PortBatchTranslator(connectWorker);
  const overlay = mountCaptionOverlay(document, onMove);
  const captions = new CaptionTranslationService({
    surface: new YoutubePlayerSurface({
      doc: document,
      window,
      log: createLogger(debugSetting(store)),
    }),
    display: overlay,
    translator,
    capacity: translator,
    target: config.target,
    maxConcurrency: config.provider.concurrency,
    sentencesPerRequest: config.captionSentencesPerRequest,
    aheadMs: config.captionAheadMs,
  });
  const detach = captions.attach();
  const unsubscribe = captions.subscribe((state) => {
    button.render(state);
    notice.render(state);

    if (state.kind === "original") translator.close();
  });

  const unlisten = listenSentenceKeys(document, (jump) => captions.jump(jump));

  const unfollow = await followSettings(store, (settings) => {
    captions.retarget(toRuntimeConfig(settings).target);
    overlay.restyle(settings.captionStyle);
    panel.render(settings.captionStyle);
  });

  return {
    captions,
    translator,
    overlay,
    async restyle(change) {
      const saved = await store.update((current) => ({
        ...current,
        captionStyle: { ...current.captionStyle, ...change },
      }));

      if (saved.isFailure) console.error("Lambë could not save the style.", saved.getError());
    },
    release() {
      unfollow();
      unlisten();
      unsubscribe();
      detach();
      captions.dispose();
      overlay.destroy();
    },
  };
}

export function startYoutube(ctx: ContentScriptContext): void {
  invalidateWhenOrphaned(ctx);

  const panel = mountCaptionPanel(
    document,
    {
      onChange: (change) => restyle(change),
      onToggle: (open) => button.showStyleOpen(open),
      onNudge: (direction) => move((overlay) => overlay.nudge(direction)),
      onHome: () => move((overlay) => overlay.goHome()),
    },
    catalogUiText,
  );
  const button = mountPlayerButton(
    document,
    { onToggle: () => toggle(), onStyle: (opener) => panel.toggle(opener) },
    catalogUiText,
  );
  const notice = mountFailureNotice(
    document,
    { onRetry: () => retry(), onSettings: () => openSettings() },
    catalogUiText,
  );
  const app = buildApp({ button, notice, panel }, (place) => restyle({ place }));
  const restyle = (change: Partial<CaptionStyle>): void => {
    void app
      .then((started) => started.restyle(change))
      .catch((cause: unknown) => console.error("Lambë could not change the style.", cause));
  };
  const move = (change: (overlay: CaptionOverlay) => void): void => {
    void app
      .then(({ overlay }) => change(overlay))
      .catch((cause: unknown) => console.error("Lambë could not move the captions.", cause));
  };
  const toggle = (): void => {
    void app
      .then(({ captions, translator }) => {
        translator.warmUp();

        return captions.toggle();
      })
      .catch((cause: unknown) => console.error("Lambë could not toggle the captions.", cause));
  };

  const retry = (): void => {
    void app
      .then(({ captions, translator }) => {
        translator.warmUp();
        captions.retry();
      })
      .catch((cause: unknown) => console.error("Lambë could not retry the captions.", cause));
  };
  const openSettings = (): void => {
    const message: OpenOptionsMessage = { type: "lambe/open-options" };

    window.addEventListener("focus", retry, { once: true, signal: ctx.signal });
    void chrome.runtime.sendMessage(message).catch((cause: unknown) => {
      console.error("Lambë could not open its settings.", cause);
    });
  };

  app.catch((cause: unknown) => console.error("Lambë could not start on YouTube.", cause));
  ctx.onInvalidated(() => {
    panel.destroy();
    notice.destroy();
    button.destroy();
    void app.then(
      (started) => started.release(),
      () => undefined,
    );
  });
}
