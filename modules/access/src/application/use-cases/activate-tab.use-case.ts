import { PAGE_SCRIPT } from "../../domain/extension-scripts";
import type { TabScripting } from "../ports/tab-scripting";
import type { ConsentGate } from "../services/consent-gate";

export type ActivationOutcome = "delivered" | "injected" | "needs-consent" | "unavailable";

export interface ActivateTabDeps {
  tabs: TabScripting;
  consent: ConsentGate;
  openOptions(): Promise<void>;
}

export interface TabRequest {
  tabId: number;
  message: unknown;
}

const MISSING_RECEIVER = "Receiving end does not exist";

function isMissingReceiver(cause: unknown): boolean {
  return cause instanceof Error && cause.message.includes(MISSING_RECEIVER);
}

export class ActivateTabUseCase {
  public constructor(private readonly deps: ActivateTabDeps) {}

  public async execute(request: TabRequest): Promise<ActivationOutcome> {
    if (!(await this.deps.consent.isOpen())) {
      await this.deps.openOptions();

      return "needs-consent";
    }

    try {
      if (await this.isDelivered(request)) return "delivered";
    } catch {
      return "unavailable";
    }

    return this.injectThenDeliver(request);
  }

  private async isDelivered({ tabId, message }: TabRequest): Promise<boolean> {
    try {
      await this.deps.tabs.sendMessage(tabId, message);

      return true;
    } catch (cause) {
      if (isMissingReceiver(cause)) return false;

      throw cause;
    }
  }

  private async injectThenDeliver({ tabId, message }: TabRequest): Promise<ActivationOutcome> {
    try {
      await this.deps.tabs.injectFiles(tabId, [PAGE_SCRIPT]);
      await this.deps.tabs.sendMessage(tabId, message);

      return "injected";
    } catch {
      return "unavailable";
    }
  }
}
