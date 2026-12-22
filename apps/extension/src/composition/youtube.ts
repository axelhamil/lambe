import { CaptionAutostartService } from "@lambe/translation/application/caption-autostart.service";
import { CaptionTranslationService } from "@lambe/translation/application/caption-translation.service";
import { isShowingTranslation } from "@lambe/translation/application/view-state";
import { PlayerVideoSource } from "@lambe/translation/infrastructure/youtube/player-video-source";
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
import { saveFile } from "../youtube/transcript/save-file";
import { mountTranscriptPanel, type TranscriptPanel } from "../youtube/transcript/transcript-panel";
import { followSettings } from "./follow-settings";
import { invalidateWhenOrphaned } from "./orphan-watch";
import { createStartChoice, type StartChoice } from "./start-choice";

interface YoutubeApp {
  captions: CaptionTranslationService;
  autostart: CaptionAutostartService;
  translator: PortBatchTranslator;
  overlay: CaptionOverlay;
  start: StartChoice;
  showTranscript(): void;
  seekTo(ms: number): void;
  restyle(change: Partial<CaptionStyle>): Promise<void>;
  release(): void;
}

interface PlayerUi {
  button: PlayerButton;
  notice: FailureNotice;
  panel: CaptionPanel;
  transcript: TranscriptPanel;
}

async function buildApp(
  { button, notice, panel, transcript }: PlayerUi,
  onMove: (place: CaptionPlace | undefined) => void,
): Promise<YoutubeApp> {
  const store = new SettingsStore(chrome.storage.local, chrome.i18n.getUILanguage());
  const config = await loadRuntimeConfig(store);
  const translator = new PortBatchTranslator(connectWorker);
  const overlay = mountCaptionOverlay(document, onMove);
  const videos = new PlayerVideoSource(document);
  const surface = new YoutubePlayerSurface({
    doc: document,
    window,
    videos,
    log: createLogger(debugSetting(store)),
  });
  const captions = new CaptionTranslationService({
    surface,
    display: overlay,
    translator,
    capacity: translator,
    target: config.target,
    maxConcurrency: config.provider.concurrency,
    sentencesPerRequest: config.captionSentencesPerRequest,
    aheadMs: config.captionAheadMs,
  });
  const autostart = new CaptionAutostartService({
    surface,
    captions,
    videos,
    warmUp: () => translator.warmUp(),
  });
  const start = createStartChoice({ store, autostart, videos, panel });
  const detach = autostart.attach();
  const showTranscript = (): void => {
    if (transcript.isOpen()) transcript.render(captions.state(), captions.transcript());
  };
  const unwatch = captions.watchTranscript(showTranscript);
  const unsubscribe = captions.subscribe((state) => {
    button.render(state);
    notice.render(state);
    showTranscript();

    if (state.kind === "original" || state.kind === "error") translator.close();
  });

  const unlisten = listenSentenceKeys(document, (jump) => captions.jump(jump));

  const unfollow = await followSettings(store, (settings) => {
    captions.retarget(toRuntimeConfig(settings).target);
    start.follow(settings);
    overlay.restyle(settings.captionStyle);
    panel.render(settings.captionStyle);
  });

  return {
    captions,
    autostart,
    translator,
    overlay,
    start,
    showTranscript,
    seekTo: (ms) => surface.seekTo(ms),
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
      unwatch();
      detach();
      captions.stop();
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
      onToggle: (open) => {
        button.showStyleOpen(open);

        if (!open) return;

        panel.offerTranscript(transcript.hasRoom());
        changeStart((start) => start.show());
      },
      onNudge: (direction) => move((overlay) => overlay.nudge(direction)),
      onHome: () => move((overlay) => overlay.goHome()),
      onStartAlways: (on) => changeStart((start) => start.setAlways(on)),
      onStartChannel: (on) => changeStart((start) => start.setChannel(on)),
      onTranscript: (opener) => transcript.toggle(opener),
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
  const transcript = mountTranscriptPanel(
    document,
    {
      onSeek: (ms) => read((started) => started.seekTo(ms)),
      onToggle: (open) => {
        panel.showTranscriptOpen(open);

        if (open) read((started) => started.showTranscript());
      },
      start: () => toggle(),
      retry: () => retry(),
      settings: () => openSettings(),
      translateAll: () => read(({ captions }) => captions.translateWhole()),
      download: (format) =>
        read(({ captions }) => {
          const file = captions.captionFile(format).toUndefined();

          if (file !== undefined) saveFile(document, file);
        }),
      stop: () => read(({ captions }) => captions.stopWhole()),
    },
    catalogUiText,
  );
  const app = buildApp({ button, notice, panel, transcript }, (place) => restyle({ place }));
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
  const read = (use: (started: YoutubeApp) => void): void => {
    void app
      .then(use)
      .catch((cause: unknown) => console.error("Lambë could not use the transcript.", cause));
  };
  const changeStart = (change: (start: StartChoice) => void | Promise<void>): void => {
    void app
      .then(({ start }) => change(start))
      .catch((cause: unknown) => console.error("Lambë could not change the start.", cause));
  };
  const toggle = (): void => {
    void app
      .then(async ({ autostart, captions, translator }) => {
        const toggled = autostart.toggle();

        if (isShowingTranslation(captions.state())) translator.warmUp();

        await toggled;
      })
      .catch((cause: unknown) => console.error("Lambë could not toggle the captions.", cause));
  };

  const retry = (): void => {
    void app
      .then(({ captions, translator }) => {
        if (captions.retry()) translator.warmUp();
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
    transcript.destroy();
    notice.destroy();
    button.destroy();
    void app.then(
      (started) => started.release(),
      () => undefined,
    );
  });
}
