import { PortBatchTranslator } from "@lambe/batches/infrastructure/messaging/port-batch-translator";
import { type CaptionsModule, createCaptions } from "@lambe/captions/captions.module";
import { PlayerVideoSource } from "@lambe/captions/infrastructure/youtube/player/player-video-source";
import { YoutubePlayerSurface } from "@lambe/captions/infrastructure/youtube/surface/youtube-player-surface";
import { EventBus } from "@lambe/kernel/event-bus";
import { ReceiveSettingsUseCase } from "@lambe/settings/application/use-cases/receive-settings.use-case";
import type { CaptionPlace } from "@lambe/settings/domain/captions/caption-style";
import { SettingsInUse } from "@lambe/settings/domain/settings-in-use/settings-in-use.aggregate";
import { SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { followCaptionSettings } from "../application/captions/follow-caption-settings";
import type { CaptionControls } from "../application/captions/ports/caption-controls";
import { CaptionStartChoice } from "../application/captions/sessions/caption-start-choice";
import { ChooseCaptionStartUseCase } from "../application/captions/use-cases/choose-caption-start.use-case";
import { OpenCaptionPanelUseCase } from "../application/captions/use-cases/open-caption-panel.use-case";
import { PlaceCaptionsUseCase } from "../application/captions/use-cases/place-captions.use-case";
import { RetryPlayerCaptionsUseCase } from "../application/captions/use-cases/retry-player-captions.use-case";
import { StyleCaptionsUseCase } from "../application/captions/use-cases/style-captions.use-case";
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
  captions: CaptionsModule;
  overlay: CaptionOverlay;
  toggleCaptions: TogglePlayerCaptionsUseCase;
  retryCaptions: RetryPlayerCaptionsUseCase;
  chooseStart: ChooseCaptionStartUseCase;
  openPanel: OpenCaptionPanelUseCase;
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
  const events = new EventBus();
  const captions = createCaptions({
    events,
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
  const player = playerCaptions({ captions, videos, translator });
  const controls: CaptionControls = {
    showStart: (view) => panel.renderStart(view),
    showStyle(style) {
      overlay.restyle(style);
      panel.render(style);
    },
  };
  const choice = new CaptionStartChoice(player, controls);
  const receiveSettings = new ReceiveSettingsUseCase(new SettingsInUse(), events);

  followCaptionSettings({ events, captions: player, choice, controls });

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

  const unfollow = await followSettings(store, (settings) => receiveSettings.execute(settings));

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

  const styleCaptions = new StyleCaptionsUseCase(saveSetting);
  const placeCaptions = new PlaceCaptionsUseCase(saveSetting);
  const panel = mountCaptionPanel(
    document,
    {
      onChange: (style) => void styleCaptions.execute(style),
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
      onSeek: (ms) => read((started) => started.captions.seekToLine.execute(ms)),
      onToggle: (open) => {
        panel.showTranscriptOpen(open);

        if (open) read((started) => started.showTranscript());
      },
      start: () => toggle(),
      retry: () => retry(),
      settings: () => fixSettings.execute(),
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
    (place) => void placeCaptions.execute(place),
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
