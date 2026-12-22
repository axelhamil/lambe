import type { KeyboardEvent, ReactNode } from "react";
import { itemAfterKey } from "./arrow-keys";
import { ToggleGroup, ToggleGroupItem } from "./components/toggle-group";

export interface Choice<T extends string> {
  value: T;
  name: string;
  face: ReactNode;
}

export interface SingleChoiceProps<T extends string> {
  label: string;
  value: T | undefined;
  choices: Choice<T>[];
  onChoose(value: T): void;
}

const SIDEWAYS: Record<string, string> = { ArrowRight: "ArrowDown", ArrowLeft: "ArrowUp" };

export function SingleChoice<T extends string>(props: SingleChoiceProps<T>) {
  const { label, value, choices, onChoose } = props;

  const tabStop = value ?? choices[0]?.value;

  const choose = (next: string): void => {
    const chosen = choices.find((choice) => choice.value === next);

    if (chosen !== undefined) onChoose(chosen.value);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>("[role=radio]")];
    const next = itemAfterKey(
      { key: SIDEWAYS[event.key] ?? event.key, target: event.target },
      items,
    );

    if (next === undefined) return;

    event.preventDefault();
    next.focus();
    choose(next.dataset.value ?? "");
  };

  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      role="radiogroup"
      rovingFocus={false}
      aria-label={label}
      value={value ?? ""}
      onValueChange={choose}
      onKeyDown={onKeyDown}
    >
      {choices.map((choice) => (
        <ToggleGroupItem
          key={choice.value}
          value={choice.value}
          data-value={choice.value}
          aria-label={choice.name}
          tabIndex={choice.value === tabStop ? 0 : -1}
          className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
        >
          {choice.face}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
