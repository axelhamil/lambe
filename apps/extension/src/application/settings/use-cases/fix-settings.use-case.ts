import type { SettingsScreen } from "../ports/settings-screen";

export class FixSettingsUseCase {
  public constructor(
    private readonly screen: SettingsScreen,
    private readonly retry: () => void,
  ) {}

  public execute(): void {
    this.screen.onReturn(this.retry);
    this.screen.open();
  }
}
