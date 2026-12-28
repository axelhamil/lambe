import type { CacheSize } from "@lambe/batches/infrastructure/cache/storage-translation-cache";
import { CircleAlertIcon } from "lucide-react";
import { toast } from "sonner";
import { t } from "../../i18n/t";
import { Alert, AlertDescription, AlertTitle } from "../../ui/components/alert";
import { Skeleton } from "../../ui/components/skeleton";
import { ConfirmAction } from "../confirm-action";
import { useOptions } from "../options-context";
import { SettingRow } from "../setting-row";
import { SettingsGroup } from "../settings-group";
import { formatBytes, formatCount } from "./cache-figures";
import { useCacheSize } from "./use-cache-size";

export interface CacheFiguresProps {
  size: CacheSize | undefined;
}

function CacheFigures({ size }: CacheFiguresProps) {
  const { uiLanguage: locale } = useOptions().host;

  return (
    <>
      <SettingRow label={t("options.cache.entries")} hint={t("options.cache.entriesHint")}>
        {size ? (
          <data className="text-2xl font-semibold tabular-nums" value={size.entries}>
            {formatCount(size.entries, locale)}
          </data>
        ) : (
          <Skeleton className="h-8 w-20" />
        )}
      </SettingRow>
      <SettingRow label={t("options.cache.bytes")} hint={t("options.cache.bytesHint")}>
        {size ? (
          <data className="text-2xl font-semibold tabular-nums" value={size.bytes}>
            {formatBytes(size.bytes, locale)}
          </data>
        ) : (
          <Skeleton className="h-8 w-20" />
        )}
      </SettingRow>
    </>
  );
}

function CacheUnavailable() {
  return (
    <Alert variant="destructive">
      <CircleAlertIcon />
      <AlertTitle>{t("options.cache.unavailableTitle")}</AlertTitle>
      <AlertDescription>{t("options.cache.unavailable")}</AlertDescription>
    </Alert>
  );
}

export function CacheSection() {
  const { size, clear: clearCache } = useCacheSize();

  const clear = async (): Promise<void> => {
    const left = await clearCache();
    const cleared = left.map(({ entries }) => entries === 0).unwrapOr(false);

    if (cleared) toast.success(t("options.cache.cleared"));
  };

  const empty = size?.map(({ entries }) => entries === 0).unwrapOr(true) ?? true;

  return (
    <SettingsGroup title={t("options.cache.deviceTitle")}>
      {size?.isNone() ? <CacheUnavailable /> : <CacheFigures size={size?.toUndefined()} />}
      <SettingRow
        label={t("options.cache.clearLabel")}
        hint={t(size?.isSome() && empty ? "options.cache.empty" : "options.cache.scope")}
      >
        <ConfirmAction
          label={t("options.cache.clear")}
          title={t("options.cache.confirmTitle")}
          description={t("options.cache.confirmBody")}
          disabled={empty}
          onConfirm={() => void clear()}
        />
      </SettingRow>
    </SettingsGroup>
  );
}
