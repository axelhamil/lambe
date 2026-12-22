import { toast } from "sonner";
import { chromeHostAccess } from "../access/host-access";
import { isConsented } from "../activation/consent-gate";
import { t } from "../i18n/t";
import { Button } from "../ui/components/button";
import { DotFace } from "./dot-face";
import { onboardingModel, onboardingOrigins } from "./onboarding-model";
import { problemNotice } from "./sections/settings-access";
import { useSettings } from "./use-settings";

export function Onboarding() {
  const { loaded, update } = useSettings();

  if (isConsented(loaded.settings)) return null;

  const consent = async (): Promise<void> => {
    const model = onboardingModel({ access: chromeHostAccess, update });
    const saved = await model.consent(loaded.settings, Date.now());

    if (saved.isFailure) toast.error(problemNotice(saved.getError()));
  };

  return (
    <section data-slot="welcome" aria-labelledby="onboarding-title">
      <div className="grid max-w-content gap-x-page gap-y-block px-gutter py-page md:p-page lg:grid-cols-settings">
        <DotFace status="on" size="large" />
        <div className="flex flex-col items-start gap-gutter">
          <h2 id="onboarding-title">{t("onboarding.title")}</h2>
          <p>{t("onboarding.disclosure")}</p>
          <p>{t("onboarding.local")}</p>
          {onboardingOrigins(loaded.settings).length > 0 && (
            <p>
              <strong>{t("onboarding.accessTitle")}</strong> {t("onboarding.access")}
            </p>
          )}
          <Button size="lg" onClick={() => void consent()}>
            {t("onboarding.consent")}
          </Button>
          <small>{t("onboarding.later")}</small>
        </div>
      </div>
    </section>
  );
}
