import type { SelectionView } from "@lambe/selection/domain/selection-translation/selection-view";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { Refusal } from "../chosen-text";
import type { ChosenText } from "./chosen-texts";

export interface SelectionCardPort {
  open(chosen: ChosenText, target: LanguageCode): void;
  refuse(reason: Refusal, target: LanguageCode): void;
  render(view: SelectionView | { kind: "not-replaced"; text: string }): void;
  close(): void;
}
