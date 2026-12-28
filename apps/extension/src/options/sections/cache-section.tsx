import { ClearTranslationCacheUseCase } from "@lambe/batches/application/use-cases/clear-translation-cache.use-case";
import {
  type CacheSize,
  StorageTranslationCache,
} from "@lambe/batches/infrastructure/cache/storage-translation-cache";
import type { Option } from "@lambe/kernel/option";
import { CircleAlertIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { t } from "../../i18n/t";
import { Alert, AlertDescription, AlertTitle } from "../../ui/components/alert";
import { Skeleton } from "../../ui/components/skeleton";
import { ConfirmAction } from "../confirm-action";
import { SettingRow } from "../setting-row";
import { SettingsGroup } from "../settings-group";
import { useSettings } from "../use-settings";
import { cacheModel, formatBytes, formatCount } from "./cache-model";

export interface CacheFiguresProps {
  size: CacheSize | undefined;
}

function CacheFigures({ size }: CacheFiguresProps) {
  const { uiLanguage: locale } = useSettings();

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

function storedCacheModel() {
  const stored = new StorageTranslationCache(chrome.storage.local);
  const clearCache = new ClearTranslationCacheUseCase(stored);

  return cacheModel({ size: () => stored.size(), clear: () => clearCache.execute() });
}

export function CacheSection() {
  const model = useMemo(storedCacheModel, []);
  const [size, setSize] = useState<Option<CacheSize> | undefined>(undefined);

  useEffect(() => {
    void model.read().then(setSize);
  }, [model]);

  const clear = async (): Promise<void> => {
    const next = await model.clear();
    const cleared = next.map(({ entries }) => entries === 0).unwrapOr(false);

    setSize(next);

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
