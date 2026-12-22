import { sha256Hasher } from "@lambe/translation/infrastructure/hashing/sha256-hasher";
import { RotateCcwIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { t } from "../../i18n/t";
import { Badge } from "../../ui/components/badge";
import { Button } from "../../ui/components/button";
import { Field, FieldDescription } from "../../ui/components/field";
import { Textarea } from "../../ui/components/textarea";
import { toastSaved } from "../saved-toast";
import { SettingsGroup } from "../settings-group";
import { useSettings } from "../use-settings";
import { type PromptVersion, promptModel } from "./prompt-model";

const ID = "prompt-cache-note";

type PromptModel = ReturnType<typeof promptModel>;

export interface PromptEditorProps {
  model: PromptModel;
}

function PromptEditor({ model }: PromptEditorProps) {
  const [draft, setDraft] = useState(model.text);
  const [version, setVersion] = useState<PromptVersion | undefined>(undefined);
  const custom = model.isCustom();
  const changed = model.hasChanges(draft);

  useEffect(() => {
    void model.version().then(setVersion);
  }, [model]);

  const save = async (): Promise<void> =>
    toastSaved(await model.save(draft), t("options.prompt.saved"));

  const reset = async (): Promise<void> =>
    toastSaved(await model.reset(), t("options.prompt.restored"));

  const saved = custom ? "options.prompt.custom" : "options.prompt.default";

  return (
    <SettingsGroup title={t("options.prompt.textTitle")} hint={t("options.prompt.hint")}>
      <Field>
        <Textarea
          className="min-h-40"
          aria-label={t("options.prompt.label")}
          aria-describedby={ID}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <div className="flex flex-wrap items-center gap-inline">
          <Badge variant="outline" role="status">
            {t(changed ? "options.prompt.unsaved" : saved)}
          </Badge>
          <span className="flex flex-1 flex-wrap justify-end gap-inline">
            <Button variant="outline" disabled={!custom} onClick={() => void reset()}>
              <RotateCcwIcon />
              {t("options.prompt.reset")}
            </Button>
            <Button disabled={!changed} onClick={() => void save()}>
              {t("options.prompt.save")}
            </Button>
          </span>
        </div>
      </Field>
      <Field>
        <FieldDescription id={ID}>{t("options.prompt.cacheNote")}</FieldDescription>
        {version && (
          <FieldDescription>
            {t("options.prompt.version", version.prompt)}{" "}
            {version.guidelinesId !== "" && t("options.prompt.guidelinesId", version.guidelinesId)}
          </FieldDescription>
        )}
      </Field>
    </SettingsGroup>
  );
}

export function PromptSection() {
  const { loaded, update } = useSettings();
  const model = useMemo(
    () => promptModel({ settings: loaded.settings, update, hasher: sha256Hasher }),
    [loaded.settings, update],
  );

  return <PromptEditor key={loaded.settings.prompt} model={model} />;
}
