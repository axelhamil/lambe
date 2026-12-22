import type { GlossaryEntry } from "@lambe/translation/domain/glossary/glossary";
import { PlusIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { languageLabel } from "../../i18n/language-label";
import { t } from "../../i18n/t";
import {
  GLOSSARY_TEXT_LIMIT,
  glossarySiteOf,
  withoutTerm,
  withTerm,
} from "../../settings/glossary";
import { Button } from "../../ui/components/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "../../ui/components/field";
import { Input } from "../../ui/components/input";
import { RemoveButton } from "../remove-button";
import { toastSaved } from "../saved-toast";
import { hintIdOf, SettingRow } from "../setting-row";
import { SettingsGroup } from "../settings-group";
import { useSettings } from "../use-settings";

const SITE_ID = "glossary-site";

const EMPTY = { term: "", translation: "", site: "" };

export interface GlossaryFieldProps {
  id: string;
  label: string;
  value: string;
  placeholder?: string;
  onChange(value: string): void;
}

export interface GlossaryItemProps {
  entry: GlossaryEntry;
  uiLanguage: string;
  onRemove(): void;
}

function GlossaryField({ id, label, value, placeholder, onChange }: GlossaryFieldProps) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        value={value}
        placeholder={placeholder}
        maxLength={GLOSSARY_TEXT_LIMIT}
        autoComplete="off"
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

function GlossaryItem({ entry, uiLanguage, onRemove }: GlossaryItemProps) {
  const { term, translation, target, site } = entry;

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-3 @md/field-group:grid-cols-3">
      <span className="wrap-anywhere">
        <bdi>{term}</bdi>
      </span>
      <span className="col-start-1 wrap-anywhere text-muted-foreground @md/field-group:col-start-2">
        {translation === "" ? t("options.translation.glossary.kept") : <bdi>{translation}</bdi>}
        {target !== "" && (
          <span className="block text-xs">{languageLabel(target, uiLanguage)}</span>
        )}
      </span>
      <span className="col-start-1 wrap-anywhere text-muted-foreground @md/field-group:col-start-3 @md/field-group:row-start-1 @md/field-group:pr-10">
        {site || t("options.translation.glossary.everySite")}
      </span>
      <span className="col-start-2 row-span-3 row-start-1 @md/field-group:col-start-3 @md/field-group:row-end-2 @md/field-group:justify-self-end">
        <RemoveButton
          label={t("options.translation.glossary.remove", term)}
          tip={t("options.translation.glossary.removeTip")}
          onRemove={onRemove}
        />
      </span>
    </li>
  );
}

export function GlossaryGroup() {
  const { loaded, update, uiLanguage } = useSettings();
  const [draft, setDraft] = useState(EMPTY);
  const [invalid, setInvalid] = useState(false);
  const { glossary, target } = loaded.settings;
  const term = draft.term.trim();

  const add = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();

    const site = glossarySiteOf(draft.site);

    setInvalid(site.isNone());

    if (site.isNone() || term === "") return;

    const translation = draft.translation.trim();
    const entry = {
      term,
      translation,
      target: translation === "" ? "" : target,
      site: site.unwrap(),
    };
    const saved = await update((current) => ({
      ...current,
      glossary: withTerm(current.glossary, entry),
    }));

    toastSaved(saved, t("options.translation.glossary.added", term));

    if (saved.isSuccess) setDraft({ ...EMPTY, site: draft.site });
  };

  const remove = async (entry: GlossaryEntry): Promise<void> =>
    toastSaved(
      await update((current) => ({
        ...current,
        glossary: withoutTerm(current.glossary, entry),
      })),
      t("options.translation.glossary.removed", entry.term),
    );

  return (
    <SettingsGroup
      title={t("options.translation.glossary.title")}
      hint={t("options.translation.glossary.hint")}
    >
      <form onSubmit={(event) => void add(event)} noValidate>
        <FieldGroup className="gap-4">
          <div className="grid gap-4 @md/field-group:grid-cols-3">
            <GlossaryField
              id="glossary-term"
              label={t("options.translation.glossary.term")}
              value={draft.term}
              onChange={(value) => setDraft({ ...draft, term: value })}
            />
            <GlossaryField
              id="glossary-translation"
              label={t("options.translation.glossary.translation")}
              placeholder={t("options.translation.glossary.kept")}
              value={draft.translation}
              onChange={(value) => setDraft({ ...draft, translation: value })}
            />
            <Field data-invalid={invalid}>
              <FieldLabel htmlFor={SITE_ID}>{t("options.translation.glossary.site")}</FieldLabel>
              <Input
                id={SITE_ID}
                value={draft.site}
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                placeholder={t("options.translation.glossary.everySite")}
                aria-invalid={invalid}
                aria-describedby={invalid ? hintIdOf(SITE_ID) : undefined}
                onChange={(event) => setDraft({ ...draft, site: event.target.value })}
              />
              {invalid && (
                <FieldError id={hintIdOf(SITE_ID)}>{t("options.sites.addInvalid")}</FieldError>
              )}
            </Field>
          </div>
          <Button type="submit" variant="outline" className="self-end" disabled={term === ""}>
            <PlusIcon />
            {t("options.translation.glossary.add")}
          </Button>
        </FieldGroup>
      </form>
      {glossary.length === 0 ? (
        <SettingRow
          label={t("options.translation.glossary.emptyTitle")}
          hint={t("options.translation.glossary.empty")}
        />
      ) : (
        <ul className="divide-y">
          {glossary.map((entry) => (
            <GlossaryItem
              key={`${entry.site} ${entry.target} ${entry.term}`}
              entry={entry}
              uiLanguage={uiLanguage}
              onRemove={() => void remove(entry)}
            />
          ))}
        </ul>
      )}
    </SettingsGroup>
  );
}
