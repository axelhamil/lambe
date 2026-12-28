export interface ChosenText {
  text: string;
  box(): DOMRect | undefined;
  isTyped?: boolean;
  isRich?: boolean;
  around?(): string;
  isFocused?(): boolean;
  replace?(translation: string): Promise<boolean>;
}

export type SelectionReading =
  { kind: "text"; selected: ChosenText } | { kind: "private" } | { kind: "nothing" };

export interface ChosenTexts {
  selected(): SelectionReading;
  typed(): ChosenText | undefined;
}
