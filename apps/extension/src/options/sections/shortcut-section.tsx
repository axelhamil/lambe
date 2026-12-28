import { ExternalLinkIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { t } from "../../i18n/t";
import { Badge } from "../../ui/components/badge";
import { Button } from "../../ui/components/button";
import { Kbd, KbdGroup } from "../../ui/components/kbd";
import { Skeleton } from "../../ui/components/skeleton";
import { useOptions } from "../options-context";
import { SettingRow } from "../setting-row";
import { SettingsGroup } from "../settings-group";
import { PassageKeyGroup } from "./passage-key-group";
import { shortcutKeys } from "./shortcut-keys";

export interface ShortcutKeysProps {
  shortcut: string | undefined;
}

function ShortcutKeys({ shortcut }: ShortcutKeysProps) {
  if (shortcut === undefined) return <Skeleton className="h-8 w-20" />;

  if (shortcut === "") return <Badge variant="outline">{t("options.shortcut.notSet")}</Badge>;

  return (
    <KbdGroup>
      {shortcutKeys(shortcut).map((key) => (
        <Kbd key={key}>{key}</Kbd>
      ))}
    </KbdGroup>
  );
}

export function ShortcutSection() {
  const { reads, host } = useOptions();
  const [shortcut, setShortcut] = useState<string | undefined>(undefined);
  const [selection, setSelection] = useState<string | undefined>(undefined);

  useEffect(() => {
    void reads.toggleShortcut().then(setShortcut);
    void reads.selectionShortcut().then(setSelection);
  }, [reads]);

  return (
    <>
      <SettingsGroup title={t("options.shortcut.everywhereTitle")}>
        <SettingRow label={t("options.shortcut.action")} hint={t("options.shortcut.actionHint")}>
          <ShortcutKeys shortcut={shortcut} />
        </SettingRow>
        <SettingRow
          label={t("options.shortcut.selection")}
          hint={t("options.shortcut.selectionHint")}
        >
          <ShortcutKeys shortcut={selection} />
        </SettingRow>
        <SettingRow
          label={t("options.shortcut.changeLabel")}
          hint={t("options.shortcut.changeHint")}
        >
          <Button variant="outline" onClick={() => void host.openShortcutsPage()}>
            <ExternalLinkIcon />
            {t("options.shortcut.change")}
          </Button>
        </SettingRow>
      </SettingsGroup>
      <PassageKeyGroup />
    </>
  );
}
