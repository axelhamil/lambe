import { t } from "../../i18n/t";
import { type CaptionStart, withoutChannel } from "../../settings/caption-start";
import { toastSaved } from "../saved-toast";
import { SettingRow } from "../setting-row";
import { SettingsGroup } from "../settings-group";
import { SwitchField } from "../switch-field";
import { useSettings } from "../use-settings";
import { ChannelList } from "./channel-list";
import { channelLabel } from "./channel-list-model";

function useCaptionStart() {
  const { loaded, update } = useSettings();

  const change = (next: (current: CaptionStart) => CaptionStart, saved: string): void => {
    void update((current) => ({ ...current, captionStart: next(current.captionStart) })).then(
      (result) => toastSaved(result, saved),
    );
  };

  return { ...loaded.settings.captionStart, change };
}

export function AlwaysStartField() {
  const { always, change } = useCaptionStart();

  return (
    <SwitchField
      id="caption-start-always"
      label={t("options.youtube.alwaysLabel")}
      description={t("options.youtube.alwaysHint")}
      checked={always}
      onCheckedChange={(on) =>
        change(
          (current) => ({ ...current, always: on }),
          t(on ? "options.youtube.alwaysOn" : "options.youtube.alwaysOff"),
        )
      }
    />
  );
}

export function StartChannelsGroup() {
  const { channels, change } = useCaptionStart();

  return (
    <SettingsGroup
      title={t("options.youtube.channelsTitle")}
      hint={t("options.youtube.channelsHint")}
    >
      {channels.length === 0 ? (
        <SettingRow
          label={t("options.youtube.channelsEmpty")}
          hint={t("options.youtube.channelsEmptyHint")}
        />
      ) : (
        <ChannelList
          channels={channels}
          onRemove={(channel) =>
            change(
              (current) => withoutChannel(current, channel.id),
              t("options.youtube.channelRemoved", channelLabel(channel)),
            )
          }
        />
      )}
    </SettingsGroup>
  );
}
