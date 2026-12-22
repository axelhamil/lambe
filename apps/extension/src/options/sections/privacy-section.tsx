import { ExternalLinkIcon } from "lucide-react";
import { t } from "../../i18n/t";
import { Button } from "../../ui/components/button";
import { ConfirmAction } from "../confirm-action";
import { PRIVACY_POLICY_URL } from "../project-links";
import { toastSaved } from "../saved-toast";
import { SettingRow } from "../setting-row";
import { SettingsGroup } from "../settings-group";
import { useSettings } from "../use-settings";
import { formatConsentDate, privacyModel } from "./privacy-model";

export function PrivacySection() {
  const { loaded, update, uiLanguage: locale } = useSettings();
  const model = privacyModel({
    settings: loaded.settings,
    update,
    manifest: () => chrome.runtime.getManifest(),
  });
  const consentAt = model.consentAt();

  const withdraw = async (): Promise<void> =>
    toastSaved(await model.withdraw(), t("options.privacy.withdrawn"));

  return (
    <>
      <SettingsGroup title={t("options.privacy.dataTitle")}>
        <div className="flex flex-col gap-list">
          <p>{t("onboarding.disclosure")}</p>
          <p>{t("onboarding.local")}</p>
        </div>
      </SettingsGroup>
      <SettingsGroup title={t("options.privacy.consentTitle")}>
        {consentAt
          .map((at) => (
            <SettingRow
              key="given"
              label={t("options.privacy.consentGiven", formatConsentDate(at, locale))}
              hint={t("options.privacy.withdrawHint")}
            >
              <ConfirmAction
                label={t("options.privacy.withdraw")}
                title={t("options.privacy.withdrawTitle")}
                description={t("options.privacy.withdrawHint")}
                onConfirm={() => void withdraw()}
              />
            </SettingRow>
          ))
          .unwrapOr(
            <SettingRow
              label={t("options.privacy.consentMissing")}
              hint={t("options.privacy.consentMissingHint")}
            />,
          )}
      </SettingsGroup>
      <SettingsGroup title={t("options.privacy.aboutTitle")}>
        <SettingRow label={t("options.privacy.version", model.version())}>
          <Button asChild variant="outline">
            <a href={PRIVACY_POLICY_URL} target="_blank" rel="noreferrer">
              <ExternalLinkIcon />
              {t("options.privacy.policy")}
            </a>
          </Button>
        </SettingRow>
      </SettingsGroup>
    </>
  );
}
