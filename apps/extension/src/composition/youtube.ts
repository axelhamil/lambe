import { PortBatchTranslator } from "@lambe/batches/infrastructure/messaging/port-batch-translator";
import { CaptionAutostartService } from "@lambe/captions/application/sessions/caption-autostart.service";
import { CaptionTranslationService } from "@lambe/captions/application/sessions/caption-translation.service";
import { PlayerVideoSource } from "@lambe/captions/infrastructure/youtube/player/player-video-source";
import { YoutubePlayerSurface } from "@lambe/captions/infrastructure/youtube/surface/youtube-player-surface";
import type { CaptionPlace } from "@lambe/settings/domain/captions/caption-style";
import { SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { isShowingTranslation } from "@lambe/translation/application/view-state";
import type { ContentScriptContext } from "wxt/utils/content-script-context";
import {
  createStartChoice,
  type StartChoice,
} from "../application/captions/sessions/caption-start-choice";
import { loadRuntimeConfig, toRuntimeConfig } from "../application/runtime-config";
import { followSettings } from "../infrastructure/chrome/follow-settings";
import { invalidateWhenOrphaned } from "../infrastructure/chrome/orphan-watch";
import { createLogger, debugSetting } from "../infrastructure/logging/logger";
import { saveSetting, tellWorker } from "../infrastructure/messaging/ask-worker";
import { connectWorker } from "../infrastructure/messaging/connect-worker";
import {
  type CaptionOverlay,
  mountCaptionOverlay,
} from "../presentation/captions/overlay/caption-overlay";
import { type CaptionPanel, mountCaptionPanel } from "../presentation/captions/panel/caption-panel";
import {
  type FailureNotice,
  mountFailureNotice,
} from "../presentation/captions/player/failure-notice";
import {
  mountPlayerButton,
  type PlayerButton,
} from "../presentation/captions/player/player-button";
import { listenSentenceKeys } from "../presentation/captions/player/sentence-keys";
import { saveFile } from "../presentation/captions/transcript/save-file";
import {
  mountTranscriptPanel,
  type TranscriptPanel,
} from "../presentation/captions/transcript/transcript-panel";
import { catalogUiText } from "../presentation/shell/i18n/ui-text";

interface YoutubeApp {
  captions: CaptionTranslationService;
  autostart: CaptionAutostartService;
  translator: PortBatchTranslator;
  overlay: CaptionOverlay;
  start: StartChoice;
  showTranscript(): void;
  seekTo(ms: number): void;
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
    run(async ({ autostart, captions, translator }) => {
      const toggled = autostart.toggle();

      if (isShowingTranslation(captions.state())) translator.warmUp();

      await toggled;
    }, "Lambë could not toggle the captions.");
  const retry = (): void =>
    run(({ captions, translator }) => {
      if (captions.retry()) translator.warmUp();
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
