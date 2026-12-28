import { CircleAlertIcon } from "lucide-react";
import { useState } from "react";
import { renderError } from "../i18n/render-error";
import { t } from "../i18n/t";
import { Alert, AlertDescription, AlertTitle } from "../ui/components/alert";
import { Button } from "../ui/components/button";
import { useOptions } from "./options-context";

export function SettingsProblem() {
  const { loaded, actions } = useOptions();
  const [keeping, setKeeping] = useState(false);

  if (keeping || loaded.problem.isNone()) return null;

  const problem = loaded.problem.unwrap();

  return (
    <div className="w-full max-w-4xl px-4 py-6 md:px-8">
      <Alert variant="destructive">
        <CircleAlertIcon />
        <AlertTitle>{t("options.shell.problemTitle")}</AlertTitle>
        <AlertDescription className="flex flex-col gap-3">
          <p>{renderError(problem)}</p>
          <ul className="flex flex-col gap-1">
            {problem.issues.map((issue) => (
              <li key={issue}>
                <code className="font-mono text-xs wrap-anywhere">{issue}</code>
              </li>
            ))}
          </ul>
          <span className="flex flex-wrap gap-2">
            <Button onClick={() => void actions.resetSettings.execute()}>
              {t("options.shell.resetDefaults")}
            </Button>
            <Button variant="outline" onClick={() => setKeeping(true)}>
              {t("options.shell.keepAndFix")}
            </Button>
          </span>
        </AlertDescription>
      </Alert>
    </div>
  );
}
