import { bubbleEverywhereState } from "@lambe/access/domain/access-state";
import { siteOriginOf } from "@lambe/access/domain/site-address";
import { dotStaysOnListedSites, siteRuleOf } from "@lambe/settings/domain/sites/site-rule";
import { GlobeIcon, PlusIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { DotLegend } from "../settings/pages/dot-legend";
import { hintIdOf, SettingRow } from "../shell/form/setting-row";
import { SettingsGroup } from "../shell/form/settings-group";
import { SwitchField } from "../shell/form/switch-field";
import { hiddenReminder } from "../shell/i18n/hidden-reminder";
import { t } from "../shell/i18n/t";
import { catalogUiText } from "../shell/i18n/ui-text";
import { useOptions } from "../shell/options-page/options-context";
import { hashOf } from "../shell/options-page/section-model";
import { useHash } from "../shell/options-page/use-hash";
import { Alert, AlertDescription, AlertTitle } from "../shell/ui/components/alert";
import { Button } from "../shell/ui/components/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "../shell/ui/components/field";
import { Input } from "../shell/ui/components/input";
import { ChangeNotice, PermissionMissing, useChangeFeedback } from "./permission-feedback";
import { type Follow, SiteItem } from "./site-item";
import { pendingOriginOf, siteHost, siteRows } from "./site-rows";
import { useGrantedOrigins } from "./use-granted-origins";

const ADD_ID = "add-site";

export interface PendingSiteProps {
  origin: string;
  follow: Follow;
  onDismiss(): void;
}

function hiddenEverywhereReminder(shortcut: string, isDotKept: boolean): string {
  if (!isDotKept) return hiddenReminder(shortcut, catalogUiText);

  return shortcut === ""
    ? t("options.sites.hiddenElsewhereWithoutShortcut")
    : t("options.sites.hiddenElsewhere", shortcut);
}

function PendingSite({ origin, follow, onDismiss }: PendingSiteProps) {
  const { actions } = useOptions();
  const host = siteHost(origin);

  const confirm = (): void => {
    const change = actions.allowSite.execute(origin);

    follow(change, t("options.sites.added", host));
    void change.then((result) => {
      if (result.isSuccess) onDismiss();
    });
  };

  return (
    <Alert>
      <GlobeIcon />
      <AlertTitle>{t("options.sites.pendingTitle", host)}</AlertTitle>
      <AlertDescription>
        <p>{t("options.sites.pendingBody")}</p>
        <span className="flex flex-wrap gap-2">
          <Button size="sm" onClick={confirm}>
            {t("options.sites.pendingConfirm")}
          </Button>
          <Button size="sm" variant="ghost" onClick={onDismiss}>
            {t("options.sites.pendingDismiss")}
          </Button>
        </span>
      </AlertDescription>
    </Alert>
  );
}

export function SitesSection() {
  const { loaded, actions, reads } = useOptions();
  const granted = useGrantedOrigins();
  const { hash, go } = useHash();
  const { notice, follow } = useChangeFeedback();
  const [draft, setDraft] = useState("");
  const [invalid, setInvalid] = useState(false);
  const settings = loaded.settings;
  const origins = granted.unwrapOr([]);
  const everywhere = bubbleEverywhereState(settings, origins);
  const rows = siteRows(settings.sites, origins);
  const prompt = pendingOriginOf(hash)
    .filter((origin) => !siteRuleOf(settings.sites, origin).autoTranslate)
    .toUndefined();

  const showEverywhere = (on: boolean): void => {
    const change = actions.showDotEverywhere.execute(on);
    const isDotKept = dotStaysOnListedSites(settings.sites);
    const reminder = on
      ? undefined
      : reads.toggleShortcut().then((shortcut) => hiddenEverywhereReminder(shortcut, isDotKept));

    follow(change, reminder);
  };

  const addSite = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();

    const origin = siteOriginOf(draft);

    setInvalid(origin.isNone());

    if (origin.isNone()) return;

    const change = actions.allowSite.execute(origin.unwrap());

    follow(change, t("options.sites.added", siteHost(origin.unwrap())));
    void change.then((result) => {
      if (result.isSuccess) setDraft("");
    });
  };

  return (
    <>
      {prompt && (
        <PendingSite origin={prompt} follow={follow} onDismiss={() => go(hashOf("sites"))} />
      )}
      <ChangeNotice notice={notice} />
      <SettingsGroup title={t("options.sites.dotTitle")}>
        <SwitchField
          id="dot-everywhere"
          label={t("options.sites.everywhereLabel")}
          description={t("options.sites.everywhereHint")}
          checked={everywhere.on}
          onCheckedChange={showEverywhere}
        >
          {granted.isSome() && everywhere.permissionMissing && (
            <PermissionMissing onRegrant={() => showEverywhere(true)} />
          )}
        </SwitchField>
        <DotLegend />
      </SettingsGroup>
      <SettingsGroup title={t("options.sites.listTitle")} hint={t("options.sites.listHint")}>
        <form onSubmit={addSite} noValidate>
          <Field data-invalid={invalid}>
            <FieldLabel htmlFor={ADD_ID}>{t("options.sites.addLabel")}</FieldLabel>
            <span className="flex gap-2">
              <Input
                id={ADD_ID}
                value={draft}
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                placeholder={t("options.sites.addPlaceholder")}
                aria-invalid={invalid}
                aria-describedby={hintIdOf(ADD_ID)}
                onChange={(event) => setDraft(event.target.value)}
              />
              <Button type="submit" variant="outline">
                <PlusIcon />
                {t("options.sites.addButton")}
              </Button>
            </span>
            {invalid ? (
              <FieldError id={hintIdOf(ADD_ID)}>{t("options.sites.addInvalid")}</FieldError>
            ) : (
              <FieldDescription id={hintIdOf(ADD_ID)}>
                {t("options.sites.addHint")}
              </FieldDescription>
            )}
          </Field>
        </form>
        {rows.length === 0 ? (
          <SettingRow label={t("options.sites.emptyTitle")} hint={t("options.sites.listEmpty")} />
        ) : (
          <ul className="grid divide-y @md/field-group:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
            {rows.map((row) => (
              <SiteItem
                key={row.rule.origin}
                row={row}
                missing={granted.isSome() && row.permissionMissing}
                follow={follow}
              />
            ))}
          </ul>
        )}
      </SettingsGroup>
    </>
  );
}
