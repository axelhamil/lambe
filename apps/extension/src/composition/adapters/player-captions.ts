import type { PortBatchTranslator } from "@lambe/batches/infrastructure/messaging/port-batch-translator";
import type { WatchedVideoSource } from "@lambe/captions/application/ports/watched-video-source";
import type { CaptionAutostartService } from "@lambe/captions/application/sessions/caption-autostart.service";
import type { CaptionTranslationService } from "@lambe/captions/application/sessions/caption-translation.service";
import { isShowingTranslation } from "@lambe/translation/application/view-state";
import type { PlayerCaptions } from "../../application/captions/ports/player-captions";

export interface CaptionParts {
  captions: CaptionTranslationService;
  autostart: CaptionAutostartService;
  videos: WatchedVideoSource;
  translator: PortBatchTranslator;
}

export function playerCaptions(parts: CaptionParts): PlayerCaptions {
  const { captions, autostart, videos, translator } = parts;

  return {
    isShown: () => isShowingTranslation(captions.state()),
    channel: () => videos.current().flatMap((video) => video.channel),
    warmUp: () => translator.warmUp(),
    toggle: () => autostart.toggle(),
    retry: () => captions.retry(),
    changeTarget: (target) => captions.retarget(target),
    followStart: (rule) => autostart.follow(rule),
    startNow: () => autostart.startNow(),
  };
}
