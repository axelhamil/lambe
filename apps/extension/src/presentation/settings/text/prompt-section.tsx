import { DEFAULT_GUIDELINES, guidelinesTextOf } from "@lambe/batches/domain/prompt/guidelines";
import { PROMPT_VERSION } from "@lambe/batches/domain/prompt/prompt-version";
import { storedGuidelinesOf } from "@lambe/settings/domain/guidelines";
import { RotateCcwIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { SettingsGroup } from "../../shell/form/settings-group";
import { t } from "../../shell/i18n/t";
import { useOptions } from "../../shell/options-page/options-context";
import { toastSaved } from "../../shell/options-page/saved-toast";
import { Badge } from "../../shell/ui/components/badge";
import { Button } from "../../shell/ui/components/button";
import { Field, FieldDescription } from "../../shell/ui/components/field";
import { Textarea } from "../../shell/ui/components/textarea";

const ID = "prompt-cache-note";

export interface PromptEditorProps {
  prompt: string;
}

function PromptEditor({ prompt }: PromptEditorProps) {
  const { actions, reads } = useOptions();
  const [draft, setDraft] = useState(() => guidelinesTextOf(prompt));
  const [guidelinesId, setGuidelinesId] = useState<string | undefined>(undefined);
  const custom = prompt !== "";
  const changed = storedGuidelinesOf(draft, DEFAULT_GUIDELINES) !== prompt;

  useEffect(() => {
    void reads.guidelinesIdOf(prompt).then(setGuidelinesId);
  }, [reads, prompt]);

  const save = async (): Promise<void> =>
    toastSaved(await actions.saveGuidelines.execute(draft), t("options.prompt.saved"));

  const reset = async (): Promise<void> =>
    toastSaved(
      await actions.changeSettings.execute({ kind: "prompt", prompt: "" }),
      t("options.prompt.restored"),
    );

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
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" role="status">
            {t(changed ? "options.prompt.unsaved" : saved)}
          </Badge>
          <span className="flex flex-1 flex-wrap justify-end gap-2">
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
        {guidelinesId !== undefined && (
          <FieldDescription>
            {t("options.prompt.version", PROMPT_VERSION)}{" "}
            {guidelinesId !== "" && t("options.prompt.guidelinesId", guidelinesId)}
          </FieldDescription>
        )}
      </Field>
    </SettingsGroup>
  );
}

export function PromptSection() {
  const { prompt } = useOptions().loaded.settings;

  return <PromptEditor key={prompt} prompt={prompt} />;
}
