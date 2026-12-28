import type { AutomaticStart } from "../services/automatic-start";
import type { AutostartSession } from "../sessions/autostart-session";

export class StartFromRuleUseCase {
  public constructor(
    private readonly autostart: AutostartSession,
    private readonly automaticStart: AutomaticStart,
  ) {}

  public execute(): void {
    this.autostart.decideAgain();
    this.automaticStart.attempt();
  }
}
