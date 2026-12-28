import { Option } from "@lambe/kernel/option";
import { ExternalLinkIcon } from "lucide-react";
import { ConfirmAction } from "../../shell/form/confirm-action";
import { SettingRow } from "../../shell/form/setting-row";
import { SettingsGroup } from "../../shell/form/settings-group";
import { t } from "../../shell/i18n/t";
import { useOptions } from "../../shell/options-page/options-context";
import { PRIVACY_POLICY_URL } from "../../shell/options-page/project-links";
import { toastSaved } from "../../shell/options-page/saved-toast";
import { Button } from "../../shell/ui/components/button";

function formatConsentDate(at: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(at);
}

export function PrivacySection() {
  const { loaded, actions, host } = useOptions();
  const consentAt = Option.fromNullable(loaded.settings.consentAt);

  const withdraw = async (): Promise<void> =>
    toastSaved(
      await actions.changeSettings.execute({ kind: "consent-withdrawn" }),
      t("options.privacy.withdrawn"),
    );

  return (
    <>
      <SettingsGroup title={t("options.privacy.dataTitle")}>
        <div className="flex flex-col gap-3">
          <p>{t("onboarding.disclosure")}</p>
          <p>{t("onboarding.local")}</p>
        </div>
      </SettingsGroup>
      <SettingsGroup title={t("options.privacy.consentTitle")}>
        {consentAt
          .map((at) => (
            <SettingRow
              key="given"
              label={t("options.privacy.consentGiven", formatConsentDate(at, host.uiLanguage))}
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
        <SettingRow label={t("options.privacy.version", host.version())}>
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
