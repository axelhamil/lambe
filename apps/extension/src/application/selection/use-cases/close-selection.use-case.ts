import type { SelectionRequests } from "../ports/selection-requests";
import type { SelectionTurn } from "../sessions/selection-turn";

export class CloseSelectionUseCase {
  public constructor(
    private readonly turn: SelectionTurn,
    private readonly requests: SelectionRequests,
  ) {}

  public execute(): void {
    this.turn.next();
    this.requests.stop();
  }
}
