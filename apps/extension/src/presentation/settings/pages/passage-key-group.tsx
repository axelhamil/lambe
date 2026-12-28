import { PASSAGE_KEYS, type PassageKey } from "@lambe/settings/domain/pages/passage-key";
import { SettingsGroup } from "../../shell/form/settings-group";
import { StepSelect } from "../../shell/form/step-select";
import type { MessageKey } from "../../shell/i18n/t";
import { t } from "../../shell/i18n/t";
import { useOptions } from "../../shell/options-page/options-context";
import { useSavedChange } from "../../shell/options-page/saved-toast";

const KEY_LABEL: Record<PassageKey, MessageKey> = {
  off: "options.shortcut.passageKey.off",
  control: "options.shortcut.passageKey.control",
  shift: "options.shortcut.passageKey.shift",
  alt: "options.shortcut.passageKey.alt",
};

export function PassageKeyGroup() {
  const { loaded } = useOptions();
  const save = useSavedChange();

  const choose = (passageKey: PassageKey): void =>
    save({ kind: "passage-key", passageKey }, t("options.shortcut.passageSaved"));

  return (
    <SettingsGroup title={t("options.shortcut.passageTitle")}>
      <StepSelect
        id="passage-key"
        label={t("options.shortcut.passageLabel")}
        hint={t("options.shortcut.passageHint")}
        value={loaded.settings.passageKey}
        steps={PASSAGE_KEYS}
        stepLabel={KEY_LABEL}
        onChange={choose}
      />
    </SettingsGroup>
  );
}
