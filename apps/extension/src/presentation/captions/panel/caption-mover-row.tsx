import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  type LucideIcon,
} from "lucide-react";
import { type KeyboardEvent, useRef } from "react";
import type { MessageKey } from "../../shell/i18n/t";
import type { UiText } from "../../shell/i18n/ui-text";
import { Button } from "../../shell/ui/components/button";
import { ButtonGroup } from "../../shell/ui/components/button-group";
import { LabeledRow } from "../../shell/ui/labeled-row";
import type { Direction } from "../overlay/caption-place";

export interface CaptionMoverRowProps {
  moved: boolean;
  text: UiText;
  onNudge(direction: Direction): void;
  onHome(): void;
}

interface Arrow {
  direction: Direction;
  key: string;
  label: MessageKey;
  Icon: LucideIcon;
}

const ARROWS: Arrow[] = [
  {
    direction: "left",
    key: "ArrowLeft",
    label: "youtube.position.left",
    Icon: ArrowLeftIcon,
  },
  { direction: "up", key: "ArrowUp", label: "youtube.position.up", Icon: ArrowUpIcon },
  { direction: "down", key: "ArrowDown", label: "youtube.position.down", Icon: ArrowDownIcon },
  {
    direction: "right",
    key: "ArrowRight",
    label: "youtube.position.right",
    Icon: ArrowRightIcon,
  },
];

export function CaptionMoverRow({ moved, text, onNudge, onHome }: CaptionMoverRowProps) {
  const arrows = useRef<HTMLDivElement>(null);
  const label = text.translate("youtube.position.label");

  const focusArrow = (direction: Direction): void =>
    arrows.current
      ?.querySelector<HTMLElement>(`[data-direction=${direction}]`)
      ?.focus({ preventScroll: true });

  const onKeyDown = (event: KeyboardEvent): void => {
    const arrow = ARROWS.find(({ key }) => key === event.key);

    if (arrow === undefined) return;

    event.preventDefault();
    focusArrow(arrow.direction);
    onNudge(arrow.direction);
  };

  const reset = (): void => {
    focusArrow("left");
    onHome();
  };

  return (
    <LabeledRow label={label}>
      <div className="flex items-center gap-2">
        {moved && (
          <Button variant="ghost" size="sm" onClick={reset}>
            {text.translate("youtube.position.reset")}
          </Button>
        )}
        <ButtonGroup ref={arrows} aria-label={label} onKeyDown={onKeyDown}>
          {ARROWS.map(({ direction, label: name, Icon }) => (
            <Button
              key={direction}
              variant="outline"
              size="icon-sm"
              data-direction={direction}
              aria-label={text.translate(name)}
              onClick={() => onNudge(direction)}
            >
              <Icon />
            </Button>
          ))}
        </ButtonGroup>
      </div>
    </LabeledRow>
  );
}
