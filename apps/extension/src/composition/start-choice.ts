import type { WatchedVideoSource } from "@lambe/captions/application/ports/watched-video-source";
import type { CaptionsModule } from "@lambe/captions/captions.module";
import type { VideoChannel } from "@lambe/captions/domain/playback/watched-video";
import type { Option } from "@lambe/kernel/option";
import { toRuntimeConfig } from "../config/runtime-config";
import { saveSetting } from "../messaging/ask-worker";
import { autostartRuleOf, DEFAULT_CAPTION_START, startsOnChannel } from "../settings/caption-start";
import type { Settings } from "../settings/settings";
import type { SettingsChange } from "../settings/settings-change";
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
  captions: Pick<CaptionsModule, "changeAutostartRule" | "startFromRule">;
  videos: WatchedVideoSource;
  panel: CaptionPanel;
}

export function createStartChoice({
  store,
  captions,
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
    captions.changeAutostartRule.execute(
      autostartRuleOf(settings, toRuntimeConfig(settings).target),
    );
    show();
  };

  const save = async (change: Extract<SettingsChange, { on: boolean }>): Promise<void> => {
    const isSaved = await saveSetting(change);
    const { settings } = await store.load();

    follow(settings);

    if (isSaved && change.on) captions.startFromRule.execute();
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
