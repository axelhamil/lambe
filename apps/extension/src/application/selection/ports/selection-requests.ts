import type { SelectionView } from "@lambe/selection/application/sessions/selection-translation";
import type {
  WritingDirection,
  WritingPlace,
} from "@lambe/selection/application/use-cases/writing-direction";
import type { PageBrief } from "@lambe/translation/domain/contract/content-brief";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";

export interface SelectionRequest {
  text: string;
  brief: PageBrief;
  target: LanguageCode;
  typedIn?: LanguageCode;
  maxConcurrency: number;
  maxSegmentsPerRequest: number;
}

export interface SelectionRequests {
  directionOf(text: string, place: WritingPlace): Promise<WritingDirection>;
  warmUp(): void;
  start(request: SelectionRequest, onView: (view: SelectionView) => void): Promise<void>;
  retry(): Promise<void>;
  stop(): void;
}
