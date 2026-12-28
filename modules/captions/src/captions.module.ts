import type { CaptionSurfaceListener } from "./application/ports/caption-surface";
import type { CaptionView } from "./application/ports/caption-view";
import { AutomaticStart, type AutomaticStartDeps } from "./application/services/automatic-start";
import { TrackAcquisition } from "./application/services/track-acquisition";
import { AutostartSession } from "./application/sessions/autostart-session";
import { CaptionSession, type CaptionSessionDeps } from "./application/sessions/caption-session";
import { ChangeAutostartRuleUseCase } from "./application/use-cases/change-autostart-rule.use-case";
import { ChangeTargetLanguageUseCase } from "./application/use-cases/change-target-language.use-case";
import { CloseCaptionsUseCase } from "./application/use-cases/close-captions.use-case";
import { ExportCaptionsUseCase } from "./application/use-cases/export-captions.use-case";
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

export type CaptionsDeps = CaptionSessionDeps & AutomaticStartDeps;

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

export function createCaptions(deps: CaptionsDeps): CaptionsModule {
  const { surface } = deps;
  const session = new CaptionSession(deps);
  const { translation } = session;
  const autostart = new AutostartSession(surface.videoId());
  const acquisition = new TrackAcquisition(session, surface);
  const automaticStart = new AutomaticStart(autostart, session, acquisition, deps);

  const receiveTrack = new ReceiveCaptionTrackUseCase(session, surface);
  const retryRefusedTrack = new RetryRefusedTrackUseCase(session, acquisition, surface);
  const followAd = new FollowAdUseCase(session, acquisition);
  const followPlayhead = new FollowPlayheadUseCase(translation, automaticStart);
  const followNextVideo = new FollowNextVideoUseCase(session, autostart, acquisition, surface);
  const followCaptionsOff = new FollowCaptionsOffUseCase(session, autostart, surface);

  const player: CaptionSurfaceListener = {
    onTrack: (track) => receiveTrack.execute(track),
    onTrackFailure: (failure) => retryRefusedTrack.execute(failure),
    onAd: (showing) => followAd.execute({ showing }),
    onPlayhead: (playheadMs, seeked) => followPlayhead.execute({ playheadMs, seeked }),
    onNavigate: (videoId) => followNextVideo.execute(videoId),
    onCaptionsOff: () => followCaptionsOff.execute(),
  };

  return {
    view: session,
    toggleCaptions: new ToggleCaptionsUseCase(session, autostart, acquisition, surface),
    retryCaptions: new RetryCaptionsUseCase(acquisition),
    translateWholeVideo: new TranslateWholeVideoUseCase(acquisition, translation),
    stopWholeVideo: new StopWholeVideoUseCase(translation),
    jumpToSentence: new JumpToSentenceUseCase(translation, surface),
    seekToLine: new SeekToLineUseCase(surface),
    exportCaptions: new ExportCaptionsUseCase(translation, surface),
    changeTargetLanguage: new ChangeTargetLanguageUseCase(session),
    changeAutostartRule: new ChangeAutostartRuleUseCase(autostart),
    startFromRule: new StartFromRuleUseCase(autostart, automaticStart),
    closeCaptions: new CloseCaptionsUseCase(session),
    watchPlayer() {
      const unsubscribe = session.subscribe((state) => autostart.followState(state));
      const unwatch = surface.watch(player);

      return () => {
        unwatch();
        unsubscribe();
      };
    },
  };
}
