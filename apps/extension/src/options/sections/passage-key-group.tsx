import {
  PASSAGE_KEYS,
  type PassageKey,
  passageKeySchema,
} from "@lambe/settings/domain/pages/passage-key";
import { z } from "zod/mini";
import type { MessageKey } from "../../i18n/t";
import { t } from "../../i18n/t";
import { useSavedChange } from "../saved-toast";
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
  const { loaded } = useSettings();
  const save = useSavedChange();

  const choose = (key: string): void =>
    save(
      (current) => ({
        ...current,
        passageKey: z.catch(passageKeySchema, current.passageKey).parse(key),
      }),
      t("options.shortcut.passageSaved"),
    );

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
