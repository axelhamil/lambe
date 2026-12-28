import type { StartChannel } from "@lambe/settings/domain/captions/caption-start";
import { useState } from "react";
import { RemoveButton } from "../../shell/form/remove-button";
import { SettingRow } from "../../shell/form/setting-row";
import { t } from "../../shell/i18n/t";
import { FieldDescription } from "../../shell/ui/components/field";
import { Input } from "../../shell/ui/components/input";
import { channelLabel, matchingChannels, SEARCH_FROM } from "./channel-list-model";

const SEARCH_ID = "channel-search";

export interface ChannelListProps {
  channels: StartChannel[];
  onRemove(channel: StartChannel): void;
}

export function ChannelList({ channels, onRemove }: ChannelListProps) {
  const [query, setQuery] = useState("");
  const searchable = channels.length >= SEARCH_FROM;
  const found = searchable ? matchingChannels(channels, query) : channels;

  return (
    <>
      {searchable && (
        <SettingRow
          htmlFor={SEARCH_ID}
          label={t("options.youtube.channelSearch", String(channels.length))}
        >
          <Input
            id={SEARCH_ID}
            type="search"
            value={query}
            autoComplete="off"
            onChange={(event) => setQuery(event.target.value)}
          />
        </SettingRow>
      )}
      {found.length === 0 ? (
        <FieldDescription role="status">{t("options.youtube.channelNotFound")}</FieldDescription>
      ) : (
        <ul className="grid gap-x-6 @md/field-group:grid-cols-2">
          {found.map((channel) => (
            <li key={channel.id} className="flex items-center justify-between gap-2">
              <bdi className="min-w-0 wrap-anywhere">{channelLabel(channel)}</bdi>
              <RemoveButton
                label={t("options.youtube.channelRemove", channelLabel(channel))}
                tip={t("options.youtube.channelRemoveTip")}
                onRemove={() => onRemove(channel)}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
