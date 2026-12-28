import type { CancelSelectionUseCase } from "@lambe/selection/application/use-cases/cancel-selection.use-case";
import type { SelectionTurn } from "../sessions/selection-turn";

export interface CloseSelectionDeps {
  turn: SelectionTurn;
  cancel: Pick<CancelSelectionUseCase, "execute">;
  closeConnection(): void;
}

export class CloseSelectionUseCase {
  public constructor(private readonly deps: CloseSelectionDeps) {}

  public execute(): void {
    const { turn, cancel, closeConnection } = this.deps;

    turn.next();
    cancel.execute();
    closeConnection();
  }
}
