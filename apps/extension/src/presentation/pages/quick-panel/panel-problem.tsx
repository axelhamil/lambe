import { pullCommand } from "@lambe/providers/domain/pull-command";
import type { ModelChoice } from "@lambe/settings/domain/models/translation-mode";
import type { ViewState } from "@lambe/translation/domain/state/view-state";
import { CircleAlertIcon, InfoIcon } from "lucide-react";
import type { UiText } from "../../shell/i18n/ui-text";
import type { NoteContent } from "../../shell/panels/note";
import { failureNote, type NoteEvents, untranslatedNote } from "../../shell/panels/note-content";
import { NoticeBody } from "../../shell/panels/notice-body";
import { CommandLine } from "../../shell/ui/command-line";
import { Alert } from "../../shell/ui/components/alert";

export interface PanelProblemProps {
  view: ViewState;
  model: ModelChoice;
  events: NoteEvents;
  text: UiText;
}

function problemOf(view: ViewState, events: NoteEvents, text: UiText): NoteContent | undefined {
  if (view.kind === "error") return failureNote(view.error, events, text);

  if (view.kind === "translated" && view.untranslated !== undefined)
    return untranslatedNote(view.untranslated, events, text);

  return undefined;
}

function missingModelOf(view: ViewState, { kind, model }: ModelChoice): string | undefined {
  const missing = view.kind === "error" && view.error.code === "PROVIDER_MODEL_MISSING";

  return missing && kind === "ollama" ? model : undefined;
}

export function PanelProblem({ view, model, events, text }: PanelProblemProps) {
  const problem = problemOf(view, events, text);
  const missing = missingModelOf(view, model);

  if (problem === undefined) return null;

  const failed = problem.role === "alert";

  return (
    <>
      <Alert role="group" variant={failed ? "destructive" : "default"}>
        {failed ? <CircleAlertIcon /> : <InfoIcon />}
        <NoticeBody failed={failed} message={problem.message} actions={problem.actions} />
      </Alert>
      {missing !== undefined && <CommandLine command={pullCommand(missing)} text={text} />}
    </>
  );
}
