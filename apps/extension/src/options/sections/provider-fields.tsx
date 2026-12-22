import type { Option } from "@lambe/kernel/option";
import { t } from "../../i18n/t";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "../../ui/components/field";
import { Input } from "../../ui/components/input";
import { RadioGroup, RadioGroupItem } from "../../ui/components/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../ui/components/select";
import { localModelGuideUrl } from "../project-links";
import { hintIdOf } from "../setting-row";
import { useSettings } from "../use-settings";
import type { ProviderDraft, ProviderKind } from "./provider-model";

const KIND_LABEL = {
  ollama: "options.provider.kind.ollama",
  "openai-compatible": "options.provider.kind.openaiCompatible",
} as const;

const KIND_DESCRIPTION = {
  ollama: "options.provider.kindDescription.ollama",
  "openai-compatible": "options.provider.kindDescription.openaiCompatible",
} as const;

const PROVIDER_KINDS: ProviderKind[] = ["ollama", "openai-compatible"];
export const isProviderKind = (value: string): value is ProviderKind =>
  PROVIDER_KINDS.some((kind) => kind === value);

export interface ModelFieldProps {
  draft: ProviderDraft;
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
  value: ProviderKind;
  onChange(value: string): void;
}

export function KindChoice({ value, onChange }: KindChoiceProps) {
  const { uiLanguage } = useSettings();

  return (
    <FieldSet>
      <FieldLegend variant="label">{t("options.provider.kindLabel")}</FieldLegend>
      <RadioGroup value={value} onValueChange={onChange} className="gap-gutter">
        {PROVIDER_KINDS.map((kind) => {
          const id = `provider-kind-${kind}`;

          return (
            <Field key={kind} orientation="horizontal">
              <RadioGroupItem value={kind} id={id} aria-describedby={hintIdOf(id)} />
              <FieldContent>
                <FieldLabel htmlFor={id}>{t(KIND_LABEL[kind])}</FieldLabel>
                <FieldDescription id={hintIdOf(id)}>{t(KIND_DESCRIPTION[kind])}</FieldDescription>
              </FieldContent>
            </Field>
          );
        })}
      </RadioGroup>
      <FieldDescription>
        {t("options.provider.guideIntro")}{" "}
        <a href={localModelGuideUrl(uiLanguage)} target="_blank" rel="noreferrer">
          {t("options.provider.guide")}
        </a>
      </FieldDescription>
    </FieldSet>
  );
}
