import type { Option } from "@lambe/kernel/option";
import type { CaptionAutostartService } from "@lambe/translation/application/caption-autostart.service";
import type { WatchedVideoSource } from "@lambe/translation/application/ports/watched-video-source";
import type { VideoChannel } from "@lambe/translation/domain/caption/watched-video";
import { toRuntimeConfig } from "../config/runtime-config";
import {
  autostartRuleOf,
  type CaptionStart,
  DEFAULT_CAPTION_START,
  startsOnChannel,
  withChannel,
  withoutChannel,
} from "../settings/caption-start";
import type { Settings } from "../settings/settings";
import type { SettingsStore } from "../settings/settings-store";
import type { CaptionPanel } from "../youtube/caption-panel";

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
      channel: openChannel().map(({ id }) => startsOnChannel(start, id)),
    });

  const follow = (settings: Settings): void => {
    start = settings.captionStart;
    autostart.follow(autostartRuleOf(settings, toRuntimeConfig(settings).target));
    show();
  };

  const save = async (
    on: boolean,
    change: (current: CaptionStart) => CaptionStart,
  ): Promise<void> => {
    const saved = await store.update((current) => ({
      ...current,
      captionStart: change(current.captionStart),
    }));
    const { settings } = await store.load();

    follow(settings);

    if (saved.isFailure) console.error("Lambë could not save the start.", saved.getError());
    else if (on) autostart.startNow();
  };

  return {
    follow,
    show,
    setAlways: (on) => save(on, (current) => ({ ...current, always: on })),
    async setChannel(on) {
      const channel = openChannel().toUndefined();

      if (channel === undefined) return;

      await save(on, (current) =>
        on ? withChannel(current, channel) : withoutChannel(current, channel.id.value),
      );
    },
  };
}
