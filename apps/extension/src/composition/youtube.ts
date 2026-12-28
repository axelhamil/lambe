import { PortBatchTranslator } from "@lambe/batches/infrastructure/messaging/port-batch-translator";
import { CaptionAutostartService } from "@lambe/captions/application/sessions/caption-autostart.service";
import { CaptionTranslationService } from "@lambe/captions/application/sessions/caption-translation.service";
import { PlayerVideoSource } from "@lambe/captions/infrastructure/youtube/player/player-video-source";
import { YoutubePlayerSurface } from "@lambe/captions/infrastructure/youtube/surface/youtube-player-surface";
import type { CaptionPlace } from "@lambe/settings/domain/captions/caption-style";
import { SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import type { ContentScriptContext } from "wxt/utils/content-script-context";
import type { CaptionControls } from "../application/captions/ports/caption-controls";
import { CaptionStartChoice } from "../application/captions/sessions/caption-start-choice";
import { ChooseCaptionStartUseCase } from "../application/captions/use-cases/choose-caption-start.use-case";
import { FollowCaptionSettingsUseCase } from "../application/captions/use-cases/follow-caption-settings.use-case";
import { OpenCaptionPanelUseCase } from "../application/captions/use-cases/open-caption-panel.use-case";
import { RetryPlayerCaptionsUseCase } from "../application/captions/use-cases/retry-player-captions.use-case";
import { TogglePlayerCaptionsUseCase } from "../application/captions/use-cases/toggle-player-captions.use-case";
import { loadRuntimeConfig } from "../application/runtime-config";
import { FixSettingsUseCase } from "../application/settings/use-cases/fix-settings.use-case";
import { followSettings } from "../infrastructure/chrome/follow-settings";
import { invalidateWhenOrphaned } from "../infrastructure/chrome/orphan-watch";
import { createLogger, debugSetting } from "../infrastructure/logging/logger";
import { saveSetting } from "../infrastructure/messaging/ask-worker";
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
import { playerCaptions } from "./adapters/player-captions";
import { settingsScreen } from "./adapters/settings-screen";

interface YoutubeApp {
  captions: CaptionTranslationService;
  overlay: CaptionOverlay;
  toggleCaptions: TogglePlayerCaptionsUseCase;
  retryCaptions: RetryPlayerCaptionsUseCase;
  chooseStart: ChooseCaptionStartUseCase;
  openPanel: OpenCaptionPanelUseCase;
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
  const player = playerCaptions({ captions, autostart, videos, translator });
  const controls: CaptionControls = {
    showStart: (view) => panel.renderStart(view),
    showStyle(style) {
      overlay.restyle(style);
      panel.render(style);
    },
  };
  const choice = new CaptionStartChoice(player, controls);
  const followCaptionSettings = new FollowCaptionSettingsUseCase({
    captions: player,
    choice,
    controls,
  });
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

  const unfollow = await followSettings(store, (settings) =>
    followCaptionSettings.execute(settings),
  );

  return {
    captions,
    overlay,
    toggleCaptions: new TogglePlayerCaptionsUseCase(player),
    retryCaptions: new RetryPlayerCaptionsUseCase(player),
    chooseStart: new ChooseCaptionStartUseCase({
      captions: player,
      choice,
      settings: store,
      save: saveSetting,
    }),
    openPanel: new OpenCaptionPanelUseCase(choice),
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
        changeStart(({ openPanel }) => openPanel.execute());
      },
      onNudge: (direction) => move((overlay) => overlay.nudge(direction)),
      onHome: () => move((overlay) => overlay.goHome()),
      onStartAlways: (on) =>
        changeStart(({ chooseStart }) => chooseStart.execute({ scope: "always", on })),
      onStartChannel: (on) =>
        changeStart(({ chooseStart }) => chooseStart.execute({ scope: "channel", on })),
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
    { onRetry: () => retry(), onSettings: () => fixSettings.execute() },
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
      settings: () => fixSettings.execute(),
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
  const changeStart = (change: (started: YoutubeApp) => void | Promise<void>): void =>
    run(change, "Lambë could not change the start.");
  const toggle = (): void =>
    run(({ toggleCaptions }) => toggleCaptions.execute(), "Lambë could not toggle the captions.");
  const retry = (): void =>
    run(({ retryCaptions }) => retryCaptions.execute(), "Lambë could not retry the captions.");
  const fixSettings = new FixSettingsUseCase(settingsScreen(ctx.signal), retry);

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
