import type { ServerKind } from "@lambe/providers/domain/server";
import { DotFace } from "../shell/brand/dot-face-view";
import type { DotStatus } from "../shell/brand/dot-state";
import { renderError } from "../shell/i18n/render-error";
import { t } from "../shell/i18n/t";
import { catalogUiText } from "../shell/i18n/ui-text";
import { CommandLine } from "../shell/ui/command-line";
import { Button } from "../shell/ui/components/button";
import { Field, FieldContent, FieldDescription, FieldTitle } from "../shell/ui/components/field";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../shell/ui/components/tabs";
import type { ConnectionView } from "./connection-view";
import { type FixGuide, ollamaParallelFix } from "./ollama-fix";

export interface StepsBySystemProps {
  intro: string;
  fix: FixGuide[];
}

function StepsBySystem({ intro, fix }: StepsBySystemProps) {
  return (
    <Tabs defaultValue="linux" className="w-full">
      <p>{intro}</p>
      <TabsList>
        {fix.map(({ os }) => (
          <TabsTrigger key={os} value={os}>
            {t(`options.provider.os.${os}`)}
          </TabsTrigger>
        ))}
      </TabsList>
      {fix.map(({ os, steps }) => (
        <TabsContent key={os} value={os}>
          <ol className="list-decimal pl-5 flex flex-col gap-3">
            {steps.map((step) => (
              <li key={step.kind === "command" ? step.text : step.note}>
                {step.kind === "command" ? (
                  <CommandLine command={step.text} text={catalogUiText} />
                ) : (
                  <span className="flex flex-col gap-2">
                    {t(`options.provider.fix.${step.note}`)}
                    {step.line
                      .map((line) => <CommandLine key={line} command={line} text={catalogUiText} />)
                      .toUndefined()}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </TabsContent>
      ))}
    </Tabs>
  );
}

interface ConnectionNotice {
  status: DotStatus;
  title: string;
  detail: string;
}

export interface ConnectionProps {
  view: ConnectionView | undefined;
  kind: ServerKind;
  installed: boolean;
  testing: boolean;
  onTest(): void;
}

function isReady(view: ConnectionView, installed: boolean): boolean {
  return view.kind === "ok" && view.models.length > 0 && installed;
}

function noticeOf(view: ConnectionView | undefined, installed: boolean): ConnectionNotice {
  if (view === undefined) {
    return {
      status: "rest",
      title: t("options.provider.untestedTitle"),
      detail: t("options.provider.untested"),
    };
  }

  if (view.kind === "denied") {
    return {
      status: "unavailable",
      title: t("options.provider.deniedTitle"),
      detail: t("options.provider.denied"),
    };
  }

  if (view.kind === "error") {
    return {
      status: "error",
      title: t("options.provider.failedTitle"),
      detail: view.fix.length > 0 ? t("options.provider.forbidden") : renderError(view.error),
    };
  }

  const count = t("options.provider.modelCount", String(view.models.length));

  return {
    status: isReady(view, installed) ? "on" : "partial",
    title: t("options.provider.connectedTitle"),
    detail:
      view.models.length === 0
        ? t("options.provider.noModels")
        : `${t(installed ? "options.provider.modelInstalled" : "options.provider.modelMissing")} ${count}`,
  };
}

function testingNotice(): ConnectionNotice {
  return {
    status: "busy",
    title: t("options.provider.testing"),
    detail: t("options.provider.untested"),
  };
}

function StartOllama() {
  return (
    <div className="flex flex-col gap-2">
      <p>{t("options.provider.startHint")}</p>
      <CommandLine command="ollama serve" text={catalogUiText} />
    </div>
  );
}

export function Connection({ view, kind, installed, testing, onTest }: ConnectionProps) {
  const notice = testing ? testingNotice() : noticeOf(view, installed);
  const failed = view?.kind === "error" && !testing ? view : undefined;
  const replies = view?.kind === "ok" && !testing ? view.replies : undefined;
  const stopped = failed?.error.code === "PROVIDER_UNREACHABLE" && kind === "ollama";

  return (
    <>
      <Field orientation="responsive">
        <div className="flex flex-1 items-center gap-4">
          <DotFace status={notice.status} size="medium" />
          <FieldContent role="status">
            <FieldTitle>{notice.title}</FieldTitle>
            <FieldDescription>{notice.detail}</FieldDescription>
          </FieldContent>
        </div>
        <Button type="button" variant="outline" onClick={onTest} disabled={testing}>
          {t("options.provider.test")}
        </Button>
      </Field>
      {stopped && <StartOllama />}
      {failed && failed.fix.length > 0 && (
        <StepsBySystem intro={t("options.provider.fixIntro")} fix={failed.fix} />
      )}
      {replies === "checking" && (
        <FieldDescription role="status">{t("options.provider.repliesChecking")}</FieldDescription>
      )}
      {replies === "oneByOne" && (
        <StepsBySystem intro={t("options.provider.repliesOneByOne")} fix={ollamaParallelFix()} />
      )}
    </>
  );
}
