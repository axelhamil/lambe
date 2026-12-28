import type { AccessRules } from "../ports/access-rules";

export class ConsentGate {
  public constructor(private readonly rules: Pick<AccessRules, "current">) {}

  public async isOpen(): Promise<boolean> {
    const { consentAt } = await this.rules.current();

    return consentAt !== undefined;
  }

  public async pass(action: () => void, openSettings: () => void): Promise<void> {
    if (await this.isOpen()) {
      action();

      return;
    }

    openSettings();
  }
}
