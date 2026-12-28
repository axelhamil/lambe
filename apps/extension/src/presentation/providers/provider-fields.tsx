import type { Option } from "@lambe/kernel/option";
import type { ServerDraft, ServerKind } from "@lambe/providers/domain/server";
import { RadioChoice } from "../shell/form/radio-choice";
import { hintIdOf } from "../shell/form/setting-row";
import { t } from "../shell/i18n/t";
import { useOptions } from "../shell/options-page/options-context";
import { localModelGuideUrl } from "../shell/options-page/project-links";
import { FieldDescription } from "../shell/ui/components/field";
import { Input } from "../shell/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../shell/ui/components/select";

const KIND_LABEL = {
  ollama: "options.provider.kind.ollama",
  "openai-compatible": "options.provider.kind.openaiCompatible",
} as const;

const KIND_DESCRIPTION = {
  ollama: "options.provider.kindDescription.ollama",
  "openai-compatible": "options.provider.kindDescription.openaiCompatible",
} as const;

const PROVIDER_KINDS: ServerKind[] = ["ollama", "openai-compatible"];
export const isProviderKind = (value: string): value is ServerKind =>
  PROVIDER_KINDS.some((kind) => kind === value);

export interface ModelFieldProps {
  draft: ServerDraft;
  models: string[];
  listed: Option<string>;
  onChange(model: string): void;
}

export function ModelField({ draft, models, listed, onChange }: ModelFieldProps) {
  if (models.length === 0) {
    return (
      <Input
        id="provider-model"
        value={draft.model}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={hintIdOf("provider-model")}
        autoComplete="off"
        spellCheck={false}
      />
    );
  }

  const missing = draft.model !== "" && listed.isNone();

  return (
    <Select value={listed.unwrapOr(draft.model)} onValueChange={onChange}>
      <SelectTrigger id="provider-model" aria-describedby={hintIdOf("provider-model")}>
        <SelectValue placeholder={t("options.provider.modelPlaceholder")} />
      </SelectTrigger>
      <SelectContent>
        {missing && (
          <SelectItem value={draft.model}>
            {t("options.provider.modelNotInstalledItem", draft.model)}
          </SelectItem>
        )}
        {models.map((model) => (
          <SelectItem key={model} value={model}>
            {model}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export interface KindChoiceProps {
  value: ServerKind;
  onChange(value: string): void;
}

export function KindChoice({ value, onChange }: KindChoiceProps) {
  const { uiLanguage } = useOptions().host;

  return (
    <RadioChoice
      id="provider-kind"
      legend={t("options.provider.kindLabel")}
      value={value}
      choices={PROVIDER_KINDS}
      label={KIND_LABEL}
      description={KIND_DESCRIPTION}
      onChange={onChange}
    >
      <FieldDescription>
        {t("options.provider.guideIntro")}{" "}
        <a href={localModelGuideUrl(uiLanguage)} target="_blank" rel="noreferrer">
          {t("options.provider.guide")}
        </a>
      </FieldDescription>
    </RadioChoice>
  );
}
