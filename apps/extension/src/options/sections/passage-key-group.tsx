import type { MessageKey } from "../../i18n/t";
import { t } from "../../i18n/t";
import { PASSAGE_KEYS, type PassageKey, passageKeySchema } from "../../settings/passage-key";
import { toastSaved } from "../saved-toast";
import { SettingsGroup } from "../settings-group";
import { StepSelect } from "../step-select";
import { useSettings } from "../use-settings";

const KEY_LABEL: Record<PassageKey, MessageKey> = {
  off: "options.shortcut.passageKey.off",
  control: "options.shortcut.passageKey.control",
  shift: "options.shortcut.passageKey.shift",
  alt: "options.shortcut.passageKey.alt",
};

export function PassageKeyGroup() {
  const { loaded, update } = useSettings();

  const choose = (key: string): void => {
    void update((current) => ({
      ...current,
      passageKey: passageKeySchema.catch(current.passageKey).parse(key),
    })).then((saved) => toastSaved(saved, t("options.shortcut.passageSaved")));
  };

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
