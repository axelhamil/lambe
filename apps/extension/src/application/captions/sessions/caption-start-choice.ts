import type { WatchedVideoSource } from "@lambe/captions/application/ports/watched-video-source";
import type { CaptionAutostartService } from "@lambe/captions/application/sessions/caption-autostart.service";
import type { VideoChannel } from "@lambe/captions/domain/playback/watched-video";
import type { Option } from "@lambe/kernel/option";
import {
  DEFAULT_CAPTION_START,
  startsOnChannel,
} from "@lambe/settings/domain/captions/caption-start";
import type { Settings } from "@lambe/settings/domain/settings";
import type { PageChange } from "@lambe/settings/domain/settings-change";
import type { SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { saveSetting } from "../../../infrastructure/messaging/ask-worker";
import type { CaptionPanel } from "../../../presentation/captions/panel/caption-panel";
import { toRuntimeConfig } from "../../runtime-config";
import { autostartRuleOf } from "../autostart-rule";

export interface StartChoice {
  follow(settings: Settings): void;
  show(): void;
  setAlways(on: boolean): Promise<void>;
  setChannel(on: boolean): Promise<void>;
}

export interface StartChoiceDeps {
  store: SettingsStore;
  autostart: CaptionAutostartService;
  videos: WatchedVideoSource;
  panel: CaptionPanel;
}

export function createStartChoice({
  store,
  autostart,
  videos,
  panel,
}: StartChoiceDeps): StartChoice {
  let start = DEFAULT_CAPTION_START;

  const openChannel = (): Option<VideoChannel> =>
    videos.current().flatMap((video) => video.channel);

  const show = (): void =>
    panel.renderStart({
      always: start.always,
      channel: openChannel().map(({ id }) => startsOnChannel(start, id.value)),
    });

  const follow = (settings: Settings): void => {
    start = settings.captionStart;
    autostart.follow(autostartRuleOf(settings, toRuntimeConfig(settings).target));
    show();
  };

  const save = async (change: Extract<PageChange, { on: boolean }>): Promise<void> => {
    const isSaved = await saveSetting(change);
    const { settings } = await store.load();

    follow(settings);

    if (isSaved && change.on) autostart.startNow();
  };

  return {
    follow,
    show,
    setAlways: (on) => save({ kind: "start-always", on }),
    async setChannel(on) {
      const channel = openChannel().toUndefined();

      if (channel === undefined) return;

      const { id, name } = channel;

      await save({ kind: "start-channel", channel: { id: id.value, name }, on });
    },
  };
}
