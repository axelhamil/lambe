import { GLOSSARY_TEXT_LIMIT, type GlossaryEntry } from "@lambe/settings/domain/glossary/glossary";
import { PlusIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { RemoveButton } from "../../shell/form/remove-button";
import { hintIdOf, SettingRow } from "../../shell/form/setting-row";
import { SettingsGroup } from "../../shell/form/settings-group";
import { languageLabel } from "../../shell/i18n/language-label";
import { renderError } from "../../shell/i18n/render-error";
import { t } from "../../shell/i18n/t";
import { useOptions } from "../../shell/options-page/options-context";
import { toastResult, useSavedChange } from "../../shell/options-page/saved-toast";
import { Button } from "../../shell/ui/components/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "../../shell/ui/components/field";
import { Input } from "../../shell/ui/components/input";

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
  const { loaded, actions, host } = useOptions();
  const save = useSavedChange();
  const [draft, setDraft] = useState(EMPTY);
  const [invalid, setInvalid] = useState(false);
  const { glossary } = loaded.settings;
  const term = draft.term.trim();

  const add = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();

    if (term === "") return;

    const added = await actions.addGlossaryTerm.execute(draft);
    const isSiteWrong = added.isFailure && added.getError().code === "SITE_ADDRESS_INVALID";

    setInvalid(isSiteWrong);

    if (isSiteWrong) return;

    toastResult(added, t("options.translation.glossary.added", term), renderError);

    if (added.isSuccess) setDraft({ ...EMPTY, site: draft.site });
  };

  const remove = (entry: GlossaryEntry): void =>
    save({ kind: "glossary-remove", entry }, t("options.translation.glossary.removed", entry.term));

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
              uiLanguage={host.uiLanguage}
              onRemove={() => remove(entry)}
            />
          ))}
        </ul>
      )}
    </SettingsGroup>
  );
}
