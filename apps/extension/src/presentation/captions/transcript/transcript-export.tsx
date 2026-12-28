import type { CaptionFileFormat } from "@lambe/captions/domain/export/caption-file";
import { useEffect, useLayoutEffect, useRef } from "react";
import type { UiText } from "../../shell/i18n/ui-text";
import { Button } from "../../shell/ui/components/button";
import type { ExportView } from "./transcript-state";

export interface TranscriptExportProps {
  view: ExportView;
  asked: CaptionFileFormat | undefined;
  text: UiText;
  onAsk(format: CaptionFileFormat | undefined): void;
  download(format: CaptionFileFormat): void;
  translateAll(): void;
}

const FORMATS: CaptionFileFormat[] = ["srt", "vtt"];

const MISSING_ID = "lambe-transcript-missing";

const isComplete = ({ missing, finishing }: ExportView): boolean => missing === 0 && !finishing;

function ExportQuestion(props: TranscriptExportProps & { asked: CaptionFileFormat }) {
  const { view, asked, text, onAsk, download, translateAll } = props;
  const finish = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => finish.current?.focus({ preventScroll: true }), []);

  const answer = (run: () => void): void => {
    run();
    onAsk(undefined);
  };

  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset brings its own layout
    <div role="group" aria-labelledby={MISSING_ID} className="flex flex-wrap items-center gap-2">
      <p id={MISSING_ID} className="shrink-0 grow basis-full">
        {view.missing === 0
          ? text.translate("youtube.transcript.changing")
          : text.translate("youtube.transcript.missing", text.number(view.missing))}
      </p>
      <Button
        ref={finish}
        size="sm"
        onClick={() =>
          answer(() => {
            if (!view.finishing) translateAll();
          })
        }
      >
        {text.translate(
          view.finishing ? "youtube.transcript.wait" : "youtube.transcript.finishFirst",
        )}
      </Button>
      <Button size="sm" variant="outline" onClick={() => answer(() => download(asked))}>
        {text.translate("youtube.transcript.anyway")}
      </Button>
    </div>
  );
}

export function TranscriptExport(props: TranscriptExportProps) {
  const { view, asked, text, onAsk, download } = props;
  const choice = useRef<HTMLDivElement>(null);
  const answered = useRef<CaptionFileFormat>(undefined);
  const complete = isComplete(view);

  useEffect(() => {
    if (complete && asked !== undefined) onAsk(undefined);
  }, [complete, asked, onAsk]);

  useLayoutEffect(() => {
    if (asked === undefined && answered.current !== undefined)
      choice.current
        ?.querySelector<HTMLElement>(`[data-format=${answered.current}]`)
        ?.focus({ preventScroll: true });

    answered.current = asked;
  }, [asked]);

  if (asked !== undefined) return <ExportQuestion {...props} asked={asked} />;

  return (
    <div ref={choice} className="flex flex-wrap items-center gap-2">
      <span className="flex-1">{text.translate("youtube.transcript.download")}</span>
      {FORMATS.map((format) => {
        const face = format.toUpperCase();

        return (
          <Button
            key={format}
            size="sm"
            variant="outline"
            data-format={format}
            aria-label={text.translate("youtube.transcript.downloadAs", face)}
            onClick={() => (complete ? download(format) : onAsk(format))}
          >
            {face}
          </Button>
        );
      })}
    </div>
  );
}
