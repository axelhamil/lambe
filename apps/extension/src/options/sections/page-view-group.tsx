import { t } from "../../i18n/t";
import { useSavedChange } from "../saved-toast";
import { SettingsGroup } from "../settings-group";
import { SwitchField } from "../switch-field";
import { useSettings } from "../use-settings";

export function PageViewGroup() {
  const { loaded } = useSettings();
  const save = useSavedChange();

  const choose = (bilingual: boolean): void =>
    save(
      (current) => ({ ...current, pageView: bilingual ? "bilingual" : "translation" }),
      t(bilingual ? "options.translation.bilingualOn" : "options.translation.bilingualOff"),
    );

  return (
    <SettingsGroup title={t("options.translation.viewTitle")}>
      <SwitchField
        id="bilingual-view"
        label={t("options.translation.bilingualLabel")}
        description={t("options.translation.bilingualHint")}
        checked={loaded.settings.pageView === "bilingual"}
        onCheckedChange={choose}
      />
    </SettingsGroup>
  );
}
