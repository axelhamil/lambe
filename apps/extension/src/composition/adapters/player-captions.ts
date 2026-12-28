import type { PortBatchTranslator } from "@lambe/batches/infrastructure/messaging/port-batch-translator";
import type { WatchedVideoSource } from "@lambe/captions/application/ports/watched-video-source";
import type { CaptionsModule } from "@lambe/captions/captions.module";
import { isShowingTranslation } from "@lambe/translation/application/view-state";
import type { PlayerCaptions } from "../../application/captions/ports/player-captions";

export interface CaptionParts {
  captions: CaptionsModule;
  videos: WatchedVideoSource;
  translator: PortBatchTranslator;
}

export function playerCaptions(parts: CaptionParts): PlayerCaptions {
  const { captions, videos, translator } = parts;

  return {
    isShown: () => isShowingTranslation(captions.view.state()),
    channel: () => videos.current().flatMap((video) => video.channel),
    warmUp: () => translator.warmUp(),
    toggle: () => captions.toggleCaptions.execute(),
    retry: () => captions.retryCaptions.execute(),
    changeTarget: (target) => void captions.changeTargetLanguage.execute({ target: target.value }),
    followStart: (rule) => void captions.changeAutostartRule.execute(rule),
    startNow: () => captions.startFromRule.execute(),
  };
}
