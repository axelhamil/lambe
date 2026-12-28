import {
  CAPTION_BACKGROUNDS,
  CAPTION_SIZES,
  type CaptionStyle,
} from "@lambe/settings/domain/captions/caption-style";
import { useLayoutEffect, useRef } from "react";
import type { CaptionStartView } from "../../../application/captions/ports/caption-controls";
import {
  CAPTION_BACKGROUND_LABEL,
  CAPTION_SIZE_LABEL,
} from "../../shell/i18n/caption-style-labels";
import type { UiText } from "../../shell/i18n/ui-text";
import { Button } from "../../shell/ui/components/button";
import { Card, CardContent } from "../../shell/ui/components/card";
import { Kbd } from "../../shell/ui/components/kbd";
import { LabeledRow } from "../../shell/ui/labeled-row";
import { SingleChoice } from "../../shell/ui/single-choice";
import { firstTabStop } from "../../shell/ui/tab-stops";
import type { Direction } from "../overlay/caption-place";
import { SENTENCE_KEYS } from "../player/sentence-keys";
import { CaptionMoverRow } from "./caption-mover-row";
import { type CaptionStartEvents, CaptionStartRow } from "./caption-start-row";

export interface CaptionPanelViewProps extends CaptionStartEvents {
  style: CaptionStyle;
  start: CaptionStartView;
  transcript: { offered: boolean; open: boolean };
  text: UiText;
  onChange(change: Partial<CaptionStyle>): void;
  onNudge(direction: Direction): void;
  onHome(): void;
  onTranscript(): void;
}

declare module "../../shell/panels/panel-kit" {
  interface PanelProps {
    captions: CaptionPanelViewProps;
  }
}

const SIZE_FACE: Record<CaptionStyle["size"], string> = {
  small: "text-xs",
  normal: "text-base",
  large: "text-xl",
  largest: "text-2xl",
};

export function CaptionPanelView(props: CaptionPanelViewProps) {
  const { style, start, transcript, text, onChange } = props;
  const panel = useRef<HTMLDivElement>(null);
  const sizeLabel = text.translate("youtube.size.label");
  const backgroundLabel = text.translate("youtube.background.label");

  useLayoutEffect(() => {
    if (panel.current !== null) firstTabStop(panel.current)?.focus({ preventScroll: true });
  }, []);

  return (
    <Card ref={panel} className="gap-0 py-3 select-none">
      <CardContent className="grid gap-2 px-3">
        {transcript.offered && (
          <LabeledRow label={text.translate("youtube.transcript.title")}>
            <Button
              variant="outline"
              size="sm"
              aria-expanded={transcript.open}
              aria-label={text.translate(
                transcript.open ? "youtube.transcript.hideLabel" : "youtube.transcript.showLabel",
              )}
              onClick={props.onTranscript}
            >
              {text.translate(
                transcript.open ? "youtube.transcript.hide" : "youtube.transcript.show",
              )}
            </Button>
          </LabeledRow>
        )}

        <LabeledRow label={sizeLabel}>
          <SingleChoice
            label={sizeLabel}
            value={style.size}
            choices={CAPTION_SIZES.map((value) => ({
              value,
              name: text.translate(CAPTION_SIZE_LABEL[value]),
              face: <span className={SIZE_FACE[value]}>A</span>,
            }))}
            onChoose={(size) => onChange({ size })}
          />
        </LabeledRow>

        <LabeledRow label={backgroundLabel}>
          <SingleChoice
            label={backgroundLabel}
            value={style.background}
            choices={CAPTION_BACKGROUNDS.map((value) => {
              const name = text.translate(CAPTION_BACKGROUND_LABEL[value]);

              return { value, name, face: name };
            })}
            onChoose={(background) => onChange({ background })}
          />
        </LabeledRow>

        <CaptionMoverRow
          moved={style.place !== undefined}
          text={text}
          onNudge={props.onNudge}
          onHome={props.onHome}
        />

        <CaptionStartRow
          view={start}
          text={text}
          onStartAlways={props.onStartAlways}
          onStartChannel={props.onStartChannel}
        />

        <LabeledRow label={text.translate("youtube.sentence.label")}>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-muted-foreground">
            {SENTENCE_KEYS.map(({ key, label }) => (
              <span key={key} className="flex items-center gap-1.5">
                <Kbd>{key}</Kbd>
                {text.translate(label)}
              </span>
            ))}
          </div>
        </LabeledRow>
      </CardContent>
    </Card>
  );
}
