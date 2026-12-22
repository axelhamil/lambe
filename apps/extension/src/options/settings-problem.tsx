import { CircleAlertIcon } from "lucide-react";
import { useState } from "react";
import { t } from "../i18n/t";
import { Alert, AlertDescription, AlertTitle } from "../ui/components/alert";
import { Button } from "../ui/components/button";
import { problemNotice } from "./sections/settings-access";
import { useSettings } from "./use-settings";

export function SettingsProblem() {
  const { loaded, reset } = useSettings();
  const [keeping, setKeeping] = useState(false);

  if (keeping || loaded.problem.isNone()) return null;

  const problem = loaded.problem.unwrap();

  return (
    <div className="w-full max-w-content px-gutter py-block md:px-page">
      <Alert variant="destructive">
        <CircleAlertIcon />
        <AlertTitle>{t("options.shell.problemTitle")}</AlertTitle>
        <AlertDescription className="flex flex-col gap-list">
          <p>{problemNotice(problem)}</p>
          <ul className="flex flex-col gap-tight">
            {problem.issues.map((issue) => (
              <li key={issue}>
                <code>{issue}</code>
              </li>
            ))}
          </ul>
          <span className="flex flex-wrap gap-inline">
            <Button onClick={() => void reset()}>{t("options.shell.resetDefaults")}</Button>
            <Button variant="outline" onClick={() => setKeeping(true)}>
              {t("options.shell.keepAndFix")}
            </Button>
          </span>
        </AlertDescription>
      </Alert>
    </div>
  );
}
