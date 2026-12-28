import { chromeHostAccess } from "@lambe/access/infrastructure/chrome/chrome-host-access";
import type { Settings } from "@lambe/settings/domain/settings";
import { siteRuleOf } from "@lambe/settings/domain/sites/site-rule";
import { GlobeIcon, PlusIcon } from "lucide-react";
import { type FormEvent, useMemo, useState } from "react";
import { currentShortcut } from "../../activation/shortcut";
import { t } from "../../i18n/t";
import { Alert, AlertDescription, AlertTitle } from "../../ui/components/alert";
import { Button } from "../../ui/components/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "../../ui/components/field";
import { Input } from "../../ui/components/input";
import { hashOf } from "../section-model";
import { hintIdOf, SettingRow } from "../setting-row";
import { SettingsGroup } from "../settings-group";
import { SwitchField } from "../switch-field";
import { useGrantedOrigins } from "../use-granted-origins";
import { useHash } from "../use-hash";
import { useSettings } from "../use-settings";
import { DotLegend } from "./dot-legend";
import { ChangeNotice, PermissionMissing, useChangeFeedback } from "./permission-feedback";
import { type Follow, hiddenToast, SiteItem, type SitesModel } from "./site-item";
import {
  bubbleEverywhereState,
  dotStaysOnListedSites,
  originOf,
  pendingOriginOf,
  siteHost,
  siteRows,
  sitesModel,
} from "./sites-model";

const ADD_ID = "add-site";

export interface PendingSiteProps {
  origin: string;
  model: SitesModel;
  follow: Follow;
  onDismiss(): void;
}

async function hiddenEverywhereToast(settings: Settings): Promise<string> {
  if (!dotStaysOnListedSites(settings)) return hiddenToast();

  const shortcut = await currentShortcut(chrome.commands);

  return shortcut === ""
    ? t("options.sites.hiddenElsewhereWithoutShortcut")
    : t("options.sites.hiddenElsewhere", shortcut);
}

function PendingSite({ origin, model, follow, onDismiss }: PendingSiteProps) {
  const host = siteHost(origin);

  const confirm = (): void => {
    const change = model.addSite(origin);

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
  const { loaded, update } = useSettings();
  const granted = useGrantedOrigins();
  const { hash, go } = useHash();
  const { notice, follow } = useChangeFeedback();
  const [draft, setDraft] = useState("");
  const [invalid, setInvalid] = useState(false);
  const model = useMemo(() => sitesModel({ access: chromeHostAccess, update }), [update]);
  const settings = loaded.settings;
  const origins = granted.unwrapOr([]);
  const everywhere = bubbleEverywhereState(settings, origins);
  const rows = siteRows(settings, origins);
  const prompt = pendingOriginOf(hash)
    .filter((origin) => !siteRuleOf(settings.sites, origin).autoTranslate)
    .toUndefined();

  const addSite = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();

    const origin = originOf(draft);

    setInvalid(origin.isNone());

    if (origin.isNone()) return;

    const change = model.addSite(origin.unwrap());

    follow(change, t("options.sites.added", siteHost(origin.unwrap())));
    void change.then((result) => {
      if (result.isSuccess) setDraft("");
    });
  };

  return (
    <>
      {prompt && (
        <PendingSite
          origin={prompt}
          model={model}
          follow={follow}
          onDismiss={() => go(hashOf("sites"))}
        />
      )}
      <ChangeNotice notice={notice} />
      <SettingsGroup title={t("options.sites.dotTitle")}>
        <SwitchField
          id="dot-everywhere"
          label={t("options.sites.everywhereLabel")}
          description={t("options.sites.everywhereHint")}
          checked={everywhere.on}
          onCheckedChange={(on) =>
            follow(model.setBubbleEverywhere(on), on ? undefined : hiddenEverywhereToast(settings))
          }
        >
          {granted.isSome() && everywhere.permissionMissing && (
            <PermissionMissing onRegrant={() => follow(model.setBubbleEverywhere(true))} />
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
                model={model}
                follow={follow}
              />
            ))}
          </ul>
        )}
      </SettingsGroup>
    </>
  );
}
