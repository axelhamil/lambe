import { PortBatchTranslator } from "@lambe/batches/infrastructure/messaging/port-batch-translator";
import { type CaptionsModule, createCaptions } from "@lambe/captions/captions.module";
import { PlayerVideoSource } from "@lambe/captions/infrastructure/youtube/player/player-video-source";
import { YoutubePlayerSurface } from "@lambe/captions/infrastructure/youtube/surface/youtube-player-surface";
import { EventBus } from "@lambe/kernel/event-bus";
import { isShowingTranslation } from "@lambe/translation/application/view-state";
import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { loadRuntimeConfig, toRuntimeConfig } from "../config/runtime-config";
import { catalogUiText } from "../i18n/ui-text";
import { createLogger, debugSetting } from "../logging/logger";
import { saveSetting, tellWorker } from "../messaging/ask-worker";
import { connectWorker } from "../messaging/connect-worker";
import type { CaptionPlace } from "../settings/caption-style";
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
  captions: CaptionsModule;
  translator: PortBatchTranslator;
  overlay: CaptionOverlay;
  start: StartChoice;
  showTranscript(): void;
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
  const captions = createCaptions({
    events: new EventBus(),
    surface,
    videos,
    display: overlay,
    translator,
    capacity: translator,
    target: config.target,
    maxConcurrency: config.provider.concurrency,
    sentencesPerRequest: config.captionSentencesPerRequest,
    aheadMs: config.captionAheadMs,
    warmUp: () => translator.warmUp(),
  });
  const start = createStartChoice({ store, captions, videos, panel });
  const detach = captions.watchPlayer();
  const showTranscript = (): void => {
    if (transcript.isOpen()) transcript.render(captions.view.state(), captions.view.transcript());
  };
  const unwatch = captions.view.watchTranscript(showTranscript);
  const unsubscribe = captions.view.subscribe((state) => {
    button.render(state);
    notice.render(state);
    showTranscript();

    if (state.kind === "original" || state.kind === "error") translator.close();
  });

  const unlisten = listenSentenceKeys(document, (jump) => captions.jumpToSentence.execute(jump));

  const unfollow = await followSettings(store, (settings) => {
    captions.changeTargetLanguage.execute({ target: toRuntimeConfig(settings).target.value });
    start.follow(settings);
    overlay.restyle(settings.captionStyle);
    panel.render(settings.captionStyle);
  });

  return {
    captions,
    translator,
    overlay,
    start,
    showTranscript,
    release() {
      unfollow();
      unlisten();
      unsubscribe();
      unwatch();
      detach();
      captions.closeCaptions.execute();
      overlay.destroy();
    },
  };
}

export function startYoutube(ctx: ContentScriptContext): void {
  invalidateWhenOrphaned(ctx);

  const panel = mountCaptionPanel(
    document,
    {
      onChange: (style) => void saveSetting({ kind: "caption-style", style }),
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
      onSeek: (ms) => read((started) => started.captions.seekToLine.execute(ms)),
      onToggle: (open) => {
        panel.showTranscriptOpen(open);

        if (open) read((started) => started.showTranscript());
      },
      start: () => toggle(),
      retry: () => retry(),
      settings: () => openSettings(),
      translateAll: () => read(({ captions }) => captions.translateWholeVideo.execute()),
      download: (format) =>
        read(({ captions }) => {
          const file = captions.exportCaptions.execute(format).toUndefined();

          if (file !== undefined) saveFile(document, file);
        }),
      stop: () => read(({ captions }) => captions.stopWholeVideo.execute()),
    },
    catalogUiText,
  );
  const app = buildApp(
    { button, notice, panel, transcript },
    (place) => void saveSetting({ kind: "caption-place", place }),
  );
  const run = (action: (started: YoutubeApp) => void | Promise<void>, failure: string): void => {
    void app.then(action).catch((cause: unknown) => console.error(failure, cause));
  };
  const move = (change: (overlay: CaptionOverlay) => void): void =>
    run(({ overlay }) => change(overlay), "Lambë could not move the captions.");
  const read = (use: (started: YoutubeApp) => void): void =>
    run(use, "Lambë could not use the transcript.");
  const changeStart = (change: (start: StartChoice) => void | Promise<void>): void =>
    run(({ start }) => change(start), "Lambë could not change the start.");
  const toggle = (): void =>
    run(({ captions, translator }) => {
      captions.toggleCaptions.execute();

      if (isShowingTranslation(captions.view.state())) translator.warmUp();
    }, "Lambë could not toggle the captions.");
  const retry = (): void =>
    run(({ captions, translator }) => {
      if (captions.retryCaptions.execute()) translator.warmUp();
    }, "Lambë could not retry the captions.");
  const openSettings = (): void => {
    window.addEventListener("focus", retry, { once: true, signal: ctx.signal });
    tellWorker({ type: "lambe/open-options" });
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
