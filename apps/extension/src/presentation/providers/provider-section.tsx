import type {
  SavedProvider,
  SaveProviderError,
} from "@lambe/providers/application/use-cases/save-provider.use-case";
import { listedModel } from "@lambe/providers/domain/listed-model";
import { type ServerDraft, withBaseUrl } from "@lambe/providers/domain/server";
import { defaultSettings } from "@lambe/settings/domain/settings";
import { CircleXIcon } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { hintIdOf, SettingRow } from "../shell/form/setting-row";
import { SettingsGroup } from "../shell/form/settings-group";
import { renderError } from "../shell/i18n/render-error";
import { t } from "../shell/i18n/t";
import { useOptions } from "../shell/options-page/options-context";
import { toastResult } from "../shell/options-page/saved-toast";
import { Alert, AlertDescription, AlertTitle } from "../shell/ui/components/alert";
import { Button } from "../shell/ui/components/button";
import { Field, FieldDescription } from "../shell/ui/components/field";
import { Input } from "../shell/ui/components/input";
import { Connection } from "./provider-connection";
import { draftOf, switchKind } from "./provider-draft";
import { isProviderKind, KindChoice, ModelField } from "./provider-fields";
import { ModeChoice } from "./provider-mode";
import { useConnection } from "./use-connection";

const DEFAULT_PROVIDER = defaultSettings("en").provider;

function saveMessage(error: SaveProviderError): string {
  switch (error.code) {
    case "ORIGIN_DENIED":
    case "BASE_URL_INVALID":
    case "MODEL_REQUIRED":
      return t(`options.provider.saveFailed.${error.code}`);
    default:
      return renderError(error);
  }
}

export function ProviderSection() {
  const { loaded, actions, reads } = useOptions();
  const { provider } = loaded.settings;
  const [draft, setDraft] = useState(() => draftOf(provider));
  const [saved, setSaved] = useState<SavedProvider>();
  const connection = useConnection();
  const { view, testing } = connection;

  useEffect(() => {
    void reads.apiKeyFor(provider.baseUrl).then((apiKey) => {
      setDraft((current) => ({ ...current, apiKey: apiKey.unwrapOr(current.apiKey) }));
    });
  }, [reads, provider.baseUrl]);

  const edit = (change: Partial<ServerDraft>, keepView = false): void => {
    setDraft((current) => ({ ...current, ...change }));
    setSaved(undefined);

    if (!keepView) connection.forget();
  };

  const changeKind = (value: string): void => {
    if (!isProviderKind(value)) return;

    setDraft((current) => switchKind(current, value));
    connection.forget();
    setSaved(undefined);
  };

  const test = (): void => {
    setSaved(undefined);
    connection.test(draft);
  };

  const chooseMode = (model: string): void => {
    edit({ model }, true);
    connection.lookUp({ ...draft, model });
  };

  const connected = view?.kind === "ok" ? view : undefined;
  const models = connected?.models ?? [];
  const listed = listedModel(draft.kind, models, draft.model);

  const save = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    void actions.saveProvider.execute(draft).then((result) => {
      setSaved(result);
      toastResult(result, t("options.provider.saved"));
    });
  };

  const failure = saved?.isFailure ? saveMessage(saved.getError()) : undefined;

  return (
    <form className="flex flex-col gap-6" onSubmit={save} noValidate>
      <SettingsGroup title={t("options.provider.serverTitle")}>
        <KindChoice value={draft.kind} onChange={changeKind} />
        <SettingRow
          htmlFor="provider-base-url"
          label={t("options.provider.baseUrlLabel")}
          hint={t("options.provider.baseUrlHint", DEFAULT_PROVIDER.baseUrl)}
        >
          <Input
            id="provider-base-url"
            type="url"
            inputMode="url"
            value={draft.baseUrl}
            onChange={(event) => edit(withBaseUrl(draft, event.target.value, provider.baseUrl))}
            aria-describedby={hintIdOf("provider-base-url")}
            autoComplete="off"
            spellCheck={false}
          />
        </SettingRow>
        {draft.kind === "openai-compatible" && (
          <SettingRow
            htmlFor="provider-api-key"
            label={t("options.provider.apiKeyLabel")}
            hint={t("options.provider.apiKeyHint")}
          >
            <Input
              id="provider-api-key"
              type="password"
              value={draft.apiKey}
              onChange={(event) => edit({ apiKey: event.target.value })}
              aria-describedby={hintIdOf("provider-api-key")}
              autoComplete="off"
              spellCheck={false}
            />
          </SettingRow>
        )}
      </SettingsGroup>
      <SettingsGroup title={t("options.provider.connectionTitle")}>
        <Connection
          view={view}
          kind={draft.kind}
          installed={listed.isSome()}
          testing={testing}
          onTest={test}
        />
      </SettingsGroup>
      <SettingsGroup title={t("options.provider.modelTitle")}>
        {draft.kind === "ollama" && (
          <ModeChoice
            kind={draft.kind}
            model={draft.model}
            models={connected?.models}
            onChange={chooseMode}
          />
        )}
        <SettingRow
          htmlFor="provider-model"
          label={t("options.provider.modelLabel")}
          hint={t("options.provider.modelHint", DEFAULT_PROVIDER.model)}
        >
          <ModelField
            draft={draft}
            models={models}
            listed={listed}
            onChange={(next) => edit({ model: next }, true)}
          />
        </SettingRow>
        {failure && (
          <Alert variant="destructive">
            <CircleXIcon />
            <AlertTitle>{t("options.shell.notSaved")}</AlertTitle>
            <AlertDescription>{failure}</AlertDescription>
          </Alert>
        )}
        <Field orientation="responsive" className="justify-between">
          <FieldDescription>{t("options.provider.saveHint")}</FieldDescription>
          <Button type="submit">{t("options.provider.save")}</Button>
        </Field>
      </SettingsGroup>
    </form>
  );
}
