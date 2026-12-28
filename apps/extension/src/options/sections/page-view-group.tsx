import { t } from "../../i18n/t";
import { useOptions } from "../options-context";
import { useSavedChange } from "../saved-toast";
import { SettingsGroup } from "../settings-group";
import { SwitchField } from "../switch-field";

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
