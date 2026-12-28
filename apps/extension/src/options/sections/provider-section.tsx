import { chromeHostAccess } from "@lambe/access/infrastructure/chrome/chrome-host-access";
import { Option } from "@lambe/kernel/option";
import { listedModel } from "@lambe/settings/domain/models/listed-model";
import { defaultSettings } from "@lambe/settings/domain/settings";
import { CircleXIcon } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { t } from "../../i18n/t";
import { Alert, AlertDescription, AlertTitle } from "../../ui/components/alert";
import { Button } from "../../ui/components/button";
import { Field, FieldDescription } from "../../ui/components/field";
import { Input } from "../../ui/components/input";
import { toastResult } from "../saved-toast";
import { hintIdOf, SettingRow } from "../setting-row";
import { SettingsGroup } from "../settings-group";
import { useSettings } from "../use-settings";
import { Connection } from "./provider-connection";
import { isProviderKind, KindChoice, ModelField } from "./provider-fields";
import { ModeChoice } from "./provider-mode";
import {
  type ConnectionView,
  editBaseUrl,
  type ProviderDraft,
  type ProviderSaveError,
  providerDraft,
  providerModel,
  type SaveResult,
  switchKind,
} from "./provider-model";
import { problemNotice } from "./settings-access";

const DEFAULT_PROVIDER = defaultSettings("en").provider;

function saveMessage(error: ProviderSaveError): string {
  switch (error.code) {
    case "ORIGIN_DENIED":
    case "BASE_URL_INVALID":
    case "MODEL_REQUIRED":
      return t(`options.provider.saveFailed.${error.code}`);
    default:
      return problemNotice(error);
  }
}

export function ProviderSection() {
  const { loaded, update, secrets } = useSettings();
  const [draft, setDraft] = useState(() => providerDraft(loaded.settings.provider, Option.none()));
  const [view, setView] = useState<ConnectionView>();
  const [testing, setTesting] = useState(false);
  const [saved, setSaved] = useState<SaveResult>();
  const repliesCheck = useRef(new AbortController());
  const savedBaseUrl = loaded.settings.provider.baseUrl;

  useEffect(() => {
    void secrets.apiKeyFor(savedBaseUrl).then((apiKey) => {
      setDraft((current) => ({ ...current, apiKey: apiKey.unwrapOr(current.apiKey) }));
    });
  }, [secrets, savedBaseUrl]);

  useEffect(() => () => repliesCheck.current.abort(), []);

  const model = () =>
    providerModel({
      extensionId: chrome.runtime.id,
      fetch: globalThis.fetch.bind(globalThis),
      hostAccess: chromeHostAccess,
      secrets,
      update,
    });

  const edit = (change: Partial<ProviderDraft>, keepView = false): void => {
    setDraft((current) => ({ ...current, ...change }));
    setSaved(undefined);

    if (!keepView) setView(undefined);
  };

  const changeKind = (value: string): void => {
    if (!isProviderKind(value)) return;

    setDraft((current) => switchKind(current, value));
    setView(undefined);
    setSaved(undefined);
  };

  const checkReplies = async (connected: ConnectionView): Promise<void> => {
    if (connected.kind !== "ok" || !connected.modelInstalled || draft.kind !== "ollama") return;

    const checking: ConnectionView = { ...connected, replies: "checking" };

    setView(checking);

    const oneByOne = await model().answersOneByOne(draft, repliesCheck.current.signal);

    setView((current) => {
      if (current !== checking) return current;

      return oneByOne ? { ...connected, replies: "oneByOne" } : connected;
    });
  };

  const test = (): void => {
    repliesCheck.current.abort();
    repliesCheck.current = new AbortController();
    setTesting(true);
    setSaved(undefined);
    void model()
      .testConnection(draft)
      .finally(() => setTesting(false))
      .then((tested) => {
        setView(tested);

        return checkReplies(tested);
      });
  };

  const chooseMode = (next: string): void => {
    edit({ model: next }, true);

    if (view !== undefined || testing) return;

    void model()
      .lookUp({ ...draft, model: next })
      .then((found) => setView((current) => current ?? found.toUndefined()));
  };

  const connected = view?.kind === "ok" ? view : undefined;
  const models = connected?.models ?? [];
  const listed = listedModel(draft.kind, models, draft.model);

  const save = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    void model()
      .save(draft)
      .then((result) => {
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
            onChange={(event) =>
              edit(editBaseUrl(draft, event.target.value, loaded.settings.provider))
            }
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
