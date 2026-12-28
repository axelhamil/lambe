import type { SelectionView } from "../../domain/selection-translation/selection-view";
import type { CurrentSelection } from "../sessions/current-selection";
import {
  type SelectionRequest,
  SelectionRequests,
  type SelectionRequestsDeps,
} from "../sessions/selection-requests";

export class TranslateSelectionUseCase {
  public constructor(
    private readonly current: CurrentSelection,
    private readonly deps: SelectionRequestsDeps,
  ) {}

  public async execute(
    request: SelectionRequest,
    onChange: (view: SelectionView) => void,
  ): Promise<void> {
    await this.current.open(new SelectionRequests(this.deps, request, onChange));
  }
}
