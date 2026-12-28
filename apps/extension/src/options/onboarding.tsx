import { disclosureOrigins } from "@lambe/access/domain/access-state";
import { isConsented } from "@lambe/settings/domain/consent";
import { toast } from "sonner";
import { renderError } from "../i18n/render-error";
import { t } from "../i18n/t";
import { Button } from "../ui/components/button";
import { Card, CardContent } from "../ui/components/card";
import { DotFace } from "./dot-face";
import { useOptions } from "./options-context";

const TITLE_ID = "onboarding-title";

export function Onboarding() {
  const { loaded, actions } = useOptions();

  if (isConsented(loaded.settings)) return null;

  const consent = async (): Promise<void> => {
    const saved = await actions.acceptDisclosure.execute(loaded.settings);

    if (saved.isFailure) toast.error(renderError(saved.getError()));
  };

  return (
    <div className="w-full max-w-4xl px-4 pt-6 md:px-8 md:pt-8">
      <Card role="region" aria-labelledby={TITLE_ID}>
        <CardContent className="flex flex-col gap-6 sm:flex-row">
          <DotFace status="on" size="large" />
          <div className="flex flex-col items-start gap-4 text-pretty">
            <h2 id={TITLE_ID} className="text-xl font-semibold tracking-tight">
              {t("onboarding.title")}
            </h2>
            <p>{t("onboarding.disclosure")}</p>
            <p>{t("onboarding.local")}</p>
            {disclosureOrigins(loaded.settings).length > 0 && (
              <p>
                <strong>{t("onboarding.accessTitle")}</strong> {t("onboarding.access")}
              </p>
            )}
            <Button onClick={() => void consent()}>{t("onboarding.consent")}</Button>
            <small className="text-muted-foreground">{t("onboarding.later")}</small>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
