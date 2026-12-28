import type { CaptionViewState as ViewState } from "@lambe/captions/application/caption-view-state";
import {
  type Transcript,
  type TranscriptProgress,
  transcriptProgress,
} from "@lambe/captions/domain/export/transcript";
import { type FailureAction, failureAdvice } from "../../shell/i18n/failure-advice";
import type { UiText } from "../../shell/i18n/ui-text";

export interface MessageView {
  message: string;
  action?: { label: string; run(): void };
  progress?: { value: number; max: number };
}

export interface TranscriptActions extends Record<FailureAction, () => void> {
  start(): void;
  translateAll(): void;
  stop(): void;
}

type Failed = Extract<ViewState, { kind: "error" }>;

function failureView({ error }: Failed, actions: TranscriptActions, text: UiText): MessageView {
  const { message, action } = failureAdvice(error, text);

  return {
    message,
    action: action.map(({ kind, label }) => ({ label, run: actions[kind] })).toUndefined(),
  };
}

export function emptyView(state: ViewState, actions: TranscriptActions, text: UiText): MessageView {
  if (state.kind === "error") return failureView(state, actions, text);

  if (state.kind === "original")
    return {
      message: text.translate("youtube.transcript.off"),
      action: { label: text.translate("youtube.transcript.start"), run: actions.start },
    };

  return { message: text.translate("youtube.transcript.loading") };
}

function coverageView(
  { translated, missed, pending, total }: TranscriptProgress,
  actions: TranscriptActions,
  text: UiText,
): MessageView {
  if (total === 0) return { message: text.translate("youtube.transcript.sameLanguage") };

  if (pending > 0)
    return {
      message: text.translate(
        "youtube.transcript.translated",
        text.number(translated),
        text.number(total),
      ),
      action: { label: text.translate("youtube.transcript.all"), run: actions.translateAll },
    };

  if (missed > 0)
    return {
      message: text.translate("youtube.transcript.left", text.number(missed)),
      action: { label: text.translate("failure.retry"), run: actions.translateAll },
    };

  return { message: text.translate("youtube.transcript.complete") };
}

export function footerView(
  state: ViewState,
  { lines, finishing }: Transcript,
  actions: TranscriptActions,
  text: UiText,
): MessageView {
  if (state.kind === "error") return failureView(state, actions, text);

  const progress = transcriptProgress(lines);

  if (!finishing) return coverageView(progress, actions, text);

  const done = progress.total - progress.pending;

  return {
    message: text.translate(
      "youtube.transcript.finishing",
      text.number(done),
      text.number(progress.total),
    ),
    progress: { value: done, max: progress.total },
    action: { label: text.translate("youtube.transcript.stop"), run: actions.stop },
  };
}

export interface ExportView {
  missing: number;
  finishing: boolean;
}

export function exportView(state: ViewState, { lines, finishing }: Transcript): ExportView {
  const { missed, pending } = transcriptProgress(lines);

  return { missing: missed + pending, finishing: finishing && state.kind !== "error" };
}
