export interface SelectedText {
  text: string;
  box(): DOMRect | undefined;
  isTyped?: boolean;
  around?(): string;
  replace?(translation: string): Promise<boolean>;
}

export interface TypedText extends SelectedText {
  isRich: boolean;
  isFocused(): boolean;
}

export type ChosenText = SelectedText & Partial<TypedText>;
