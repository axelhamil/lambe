import type { ViewState } from "@lambe/translation/application/view-state";
import { failureAdvice } from "../i18n/failure-advice";
import { hiddenReminder } from "../i18n/hidden-reminder";
import type { UiText } from "../i18n/ui-text";
import type { NoteAction, NoteContent } from "./dot-note";

export interface NoteEvents {
  retry(): void;
  openSettings(): void;
}

type Failure = Extract<ViewState, { kind: "error" }>["error"];

function retryAction(events: NoteEvents, text: UiText): NoteAction {
  return { label: text.translate("failure.retry"), run: () => events.retry() };
}

export function failureNote(failure: Failure, events: NoteEvents, text: UiText): NoteContent {
  const { message, action } = failureAdvice(failure, text);
  const retry = retryAction(events, text);
  const remedy = action
    .filter(({ kind }) => kind === "settings")
    .map(({ label }) => [{ label, run: () => events.openSettings() }])
    .unwrapOr([]);

  return { role: "alert", message, actions: [...remedy, retry], brief: false };
}

export function untranslatedNote(count: number, events: NoteEvents, text: UiText): NoteContent {
  return {
    role: "status",
    message: text.translate("note.untranslated", `${count}`),
    actions: [retryAction(events, text)],
    brief: true,
  };
}

export function hiddenNote(shortcut: string, text: UiText): NoteContent {
  return { role: "status", message: hiddenReminder(shortcut, text), actions: [], brief: true };
}
