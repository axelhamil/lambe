import type { Result } from "@lambe/kernel/result";
import type { AccessNeeds } from "../../domain/access-needs";
import { disclosureOrigins } from "../../domain/access-state";
import type { AccessRules, RulesProblem } from "../ports/access-rules";
import type { HostAccess } from "../ports/host-access";

export interface AcceptDisclosureDeps {
  rules: AccessRules;
  access: HostAccess;
  now(): number;
}

export class AcceptDisclosureUseCase {
  public constructor(private readonly deps: AcceptDisclosureDeps) {}

  public async execute(
    wanted: Pick<AccessNeeds, "bubbleEverywhere" | "youtube">,
  ): Promise<Result<AccessNeeds, RulesProblem>> {
    const at = this.deps.now();

    await this.askAccess(disclosureOrigins(wanted));

    return this.deps.rules.change({ kind: "consent-given", at });
  }

  private async askAccess(origins: string[]): Promise<void> {
    if (origins.length === 0) return;

    await this.deps.access.request(origins).catch(() => false);
  }
}
