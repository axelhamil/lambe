import type { EventBus } from "@lambe/kernel/event-bus";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { FollowStartOnCaptionsTurnedOn } from "./application/event-handlers/follow-start.on-captions-turned-on";
import { HoldVideoOnCaptionsFailed } from "./application/event-handlers/hold-video.on-captions-failed";
import { HoldVideoOnCaptionsTurnedOff } from "./application/event-handlers/hold-video.on-captions-turned-off";
import { ReleaseVideoOnCaptionsTranslated } from "./application/event-handlers/release-video.on-captions-translated";
import type { CaptionDisplay } from "./application/ports/caption-display";
import type { CaptionView } from "./application/ports/caption-view";
import { AutomaticStart, type AutomaticStartDeps } from "./application/services/automatic-start";
import { TrackAcquisition } from "./application/services/track-acquisition";
import { CaptionFeed } from "./application/sessions/caption-feed";
import {
  TrackTranslation,
  type TrackTranslationDeps,
} from "./application/sessions/track-translation";
import { type TrackDelays, TrackWait } from "./application/sessions/track-wait";
import { ChangeAutostartRuleUseCase } from "./application/use-cases/change-autostart-rule.use-case";
import { ChangeTargetLanguageUseCase } from "./application/use-cases/change-target-language.use-case";
import { CloseCaptionsUseCase } from "./application/use-cases/close-captions.use-case";
import { EndTrackWaitUseCase } from "./application/use-cases/end-track-wait.use-case";
import { ExportCaptionsUseCase } from "./application/use-cases/export-captions.use-case";
import { FinishQueueUseCase } from "./application/use-cases/finish-queue.use-case";
import { FinishShorteningUseCase } from "./application/use-cases/finish-shortening.use-case";
import { FollowAdUseCase } from "./application/use-cases/follow-ad.use-case";
import { FollowCaptionsOffUseCase } from "./application/use-cases/follow-captions-off.use-case";
import { FollowNextVideoUseCase } from "./application/use-cases/follow-next-video.use-case";
import { FollowPlayheadUseCase } from "./application/use-cases/follow-playhead.use-case";
import { JumpToSentenceUseCase } from "./application/use-cases/jump-to-sentence.use-case";
import { ReceiveCaptionTrackUseCase } from "./application/use-cases/receive-caption-track.use-case";
import { RetryCaptionsUseCase } from "./application/use-cases/retry-captions.use-case";
import { RetryRefusedTrackUseCase } from "./application/use-cases/retry-refused-track.use-case";
import { SeekToLineUseCase } from "./application/use-cases/seek-to-line.use-case";
import { StartFromRuleUseCase } from "./application/use-cases/start-from-rule.use-case";
import { StopWholeVideoUseCase } from "./application/use-cases/stop-whole-video.use-case";
import { ToggleCaptionsUseCase } from "./application/use-cases/toggle-captions.use-case";
import { TranslateWholeVideoUseCase } from "./application/use-cases/translate-whole-video.use-case";
import { CaptionsFailedEvent } from "./domain/captions/events/captions-failed.event";
import { CaptionsTranslatedEvent } from "./domain/captions/events/captions-translated.event";
import { CaptionsTurnedOffEvent } from "./domain/captions/events/captions-turned-off.event";
import { CaptionsTurnedOnEvent } from "./domain/captions/events/captions-turned-on.event";
import { VideoCaptions } from "./domain/captions/video-captions.aggregate";
import { Autostart } from "./domain/playback/autostart.aggregate";
import { TranslatedTracks } from "./domain/track/translated-tracks";

export interface CaptionsDeps extends TrackTranslationDeps, TrackDelays, AutomaticStartDeps {
  display: CaptionDisplay;
  target: LanguageCode;
  events: EventBus;
}

export interface CaptionsModule {
  view: CaptionView;
  toggleCaptions: ToggleCaptionsUseCase;
  retryCaptions: RetryCaptionsUseCase;
  translateWholeVideo: TranslateWholeVideoUseCase;
  stopWholeVideo: StopWholeVideoUseCase;
  jumpToSentence: JumpToSentenceUseCase;
  seekToLine: SeekToLineUseCase;
  exportCaptions: ExportCaptionsUseCase;
  changeTargetLanguage: ChangeTargetLanguageUseCase;
  changeAutostartRule: ChangeAutostartRuleUseCase;
  startFromRule: StartFromRuleUseCase;
  closeCaptions: CloseCaptionsUseCase;
  watchPlayer(): () => void;
}

function startAutomaticallyFrom(events: EventBus, autostart: Autostart): void {
  const followStart = new FollowStartOnCaptionsTurnedOn(autostart);
  const holdStopped = new HoldVideoOnCaptionsTurnedOff(autostart);
  const holdFailed = new HoldVideoOnCaptionsFailed(autostart);
  const release = new ReleaseVideoOnCaptionsTranslated(autostart);

  events.subscribe(CaptionsTurnedOnEvent, (event) => followStart.handle(event));
  events.subscribe(CaptionsTurnedOffEvent, (event) => holdStopped.handle(event));
  events.subscribe(CaptionsFailedEvent, (event) => holdFailed.handle(event));
  events.subscribe(CaptionsTranslatedEvent, (event) => release.handle(event));
}

export function createCaptions(deps: CaptionsDeps): CaptionsModule {
  const { surface, events } = deps;
  const captions = new VideoCaptions();
  const tracks = new TranslatedTracks(deps.target);
  const autostart = new Autostart(surface.videoId());

  const feed = new CaptionFeed(captions, deps.display);
  const wait = new TrackWait(deps, () => endTrackWait.execute());
  const translation = new TrackTranslation(
    captions,
    tracks,
    feed,
    wait,
    {
      drained: (failure) => finishQueue.execute(failure),
      shortened: () => finishShortening.execute(),
    },
    deps,
  );
  const acquisition = new TrackAcquisition(captions, translation, wait, feed, surface);
  const automaticStart = new AutomaticStart(autostart, captions, acquisition, deps);

  const endTrackWait = new EndTrackWaitUseCase(captions, acquisition, wait, events);
  const finishQueue = new FinishQueueUseCase(captions, translation, feed, events);
  const finishShortening = new FinishShorteningUseCase(translation);

  const receiveTrack = new ReceiveCaptionTrackUseCase(captions, translation, surface, events);
  const retryRefused = new RetryRefusedTrackUseCase(captions, acquisition, wait, surface, events);
  const followAd = new FollowAdUseCase(captions, acquisition, wait, events);
  const followPlayhead = new FollowPlayheadUseCase(captions, translation, automaticStart, events);
  const followNextVideo = new FollowNextVideoUseCase(
    captions,
    autostart,
    acquisition,
    translation,
    surface,
    events,
  );
  const followCaptionsOff = new FollowCaptionsOffUseCase(
    captions,
    autostart,
    translation,
    surface,
    events,
  );

  startAutomaticallyFrom(events, autostart);

  return {
    view: {
      state: () => captions.state(),
      subscribe: (listener) => feed.subscribe(listener),
      transcript: () => translation.transcript(),
      watchTranscript: (watcher) => feed.watchTranscript(watcher),
      whenIdle: () => translation.whenIdle(),
    },
    toggleCaptions: new ToggleCaptionsUseCase(captions, acquisition, translation, surface, events),
    retryCaptions: new RetryCaptionsUseCase(captions, acquisition, events),
    translateWholeVideo: new TranslateWholeVideoUseCase(captions, acquisition, translation, events),
    stopWholeVideo: new StopWholeVideoUseCase(translation),
    jumpToSentence: new JumpToSentenceUseCase(captions, surface),
    seekToLine: new SeekToLineUseCase(surface),
    exportCaptions: new ExportCaptionsUseCase(captions, surface),
    changeTargetLanguage: new ChangeTargetLanguageUseCase(captions, tracks, translation, events),
    changeAutostartRule: new ChangeAutostartRuleUseCase(autostart),
    startFromRule: new StartFromRuleUseCase(captions, autostart, automaticStart, events),
    closeCaptions: new CloseCaptionsUseCase(captions, translation, events),
    watchPlayer: () =>
      surface.watch({
        onTrack: (track) => receiveTrack.execute(track),
        onTrackFailure: (failure) => retryRefused.execute(failure),
        onAd: (showing) => followAd.execute({ showing }),
        onPlayhead: (playheadMs, seeked) => followPlayhead.execute({ playheadMs, seeked }),
        onNavigate: (videoId) => followNextVideo.execute(videoId),
        onCaptionsOff: () => followCaptionsOff.execute(),
      }),
  };
}
