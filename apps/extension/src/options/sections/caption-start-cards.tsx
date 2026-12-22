import { Trash2Icon, TvIcon } from "lucide-react";
import { t } from "../../i18n/t";
import { type CaptionStart, type StartChannel, withoutChannel } from "../../settings/caption-start";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "../components/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "../components/ui/item";
import { Tipped } from "../help-tip";
import { toastSaved } from "../saved-toast";
import { SwitchField } from "../switch-field";
import { useSettings } from "../use-settings";

export interface ChannelItemProps {
  name: string;
  onRemove(): void;
}

function ChannelItem({ name, onRemove }: ChannelItemProps) {
  return (
    <Item variant="outline" role="listitem">
      <ItemMedia variant="icon">
        <TvIcon />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{name}</ItemTitle>
      </ItemContent>
      <ItemActions>
        <Tipped tip={t("options.youtube.channelRemoveTip")}>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("options.youtube.channelRemove", name)}
            onClick={onRemove}
          >
            <Trash2Icon />
          </Button>
        </Tipped>
      </ItemActions>
    </Item>
  );
}

function NoChannels() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <TvIcon />
        </EmptyMedia>
        <EmptyTitle>{t("options.youtube.channelsEmpty")}</EmptyTitle>
        <EmptyDescription>{t("options.youtube.channelsEmptyHint")}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

function labelOf({ id, name }: StartChannel): string {
  return name || id;
}

export function CaptionStartCards() {
  const { loaded, update } = useSettings();
  const { always, channels } = loaded.settings.captionStart;

  const change = (next: (current: CaptionStart) => CaptionStart, saved: string): void => {
    void update((current) => ({ ...current, captionStart: next(current.captionStart) })).then(
      (result) => toastSaved(result, saved),
    );
  };

  return (
    <>
      <Card>
        <CardContent>
          <SwitchField
            id="caption-start-always"
            label={t("options.youtube.alwaysLabel")}
            description={t("options.youtube.alwaysHint")}
            tip={t("options.youtube.alwaysTip")}
            checked={always}
            onCheckedChange={(on) =>
              change(
                (current) => ({ ...current, always: on }),
                t(on ? "options.youtube.alwaysOn" : "options.youtube.alwaysOff"),
              )
            }
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t("options.youtube.channelsTitle")}</h2>
          </CardTitle>
          <CardDescription>{t("options.youtube.channelsHint")}</CardDescription>
        </CardHeader>
        <CardContent>
          {channels.length === 0 ? (
            <NoChannels />
          ) : (
            <ItemGroup className="gap-list">
              {channels.map((channel) => (
                <ChannelItem
                  key={channel.id}
                  name={labelOf(channel)}
                  onRemove={() =>
                    change(
                      (current) => withoutChannel(current, channel.id),
                      t("options.youtube.channelRemoved", labelOf(channel)),
                    )
                  }
                />
              ))}
            </ItemGroup>
          )}
        </CardContent>
      </Card>
    </>
  );
}
