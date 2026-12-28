import { SettingsGroup } from "../../shell/form/settings-group";
import { SwitchField } from "../../shell/form/switch-field";
import { t } from "../../shell/i18n/t";
import { useOptions } from "../../shell/options-page/options-context";
import { useSavedChange } from "../../shell/options-page/saved-toast";

export function PageViewGroup() {
  const { loaded } = useOptions();
  const save = useSavedChange();

  const choose = (bilingual: boolean): void =>
    save(
      { kind: "page-view", pageView: bilingual ? "bilingual" : "translation" },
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
