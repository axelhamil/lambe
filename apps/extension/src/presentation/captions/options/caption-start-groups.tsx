import { SettingRow } from "../../shell/form/setting-row";
import { SettingsGroup } from "../../shell/form/settings-group";
import { SwitchField } from "../../shell/form/switch-field";
import { t } from "../../shell/i18n/t";
import { useOptions } from "../../shell/options-page/options-context";
import { useSavedChange } from "../../shell/options-page/saved-toast";
import { ChannelList } from "./channel-list";
import { channelLabel } from "./channel-list-model";

export function AlwaysStartField() {
  const { always } = useOptions().loaded.settings.captionStart;
  const save = useSavedChange();

  return (
    <SwitchField
      id="caption-start-always"
      label={t("options.youtube.alwaysLabel")}
      description={t("options.youtube.alwaysHint")}
      checked={always}
      onCheckedChange={(on) =>
        save(
          { kind: "start-always", on },
          t(on ? "options.youtube.alwaysOn" : "options.youtube.alwaysOff"),
        )
      }
    />
  );
}

export function StartChannelsGroup() {
  const { channels } = useOptions().loaded.settings.captionStart;
  const save = useSavedChange();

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
            save(
              { kind: "start-channel", channel, on: false },
              t("options.youtube.channelRemoved", channelLabel(channel)),
            )
          }
        />
      )}
    </SettingsGroup>
  );
}
