import type { Result } from "@lambe/kernel/result";
import type { AccessNeeds, SiteNeeds } from "../../domain/access-needs";

export type AccessChange =
  | { kind: "dot-everywhere"; on: boolean }
  | { kind: "youtube"; on: boolean }
  | { kind: "consent-given"; at: number }
  | { kind: "site-rule"; origin: string; rule: Partial<Omit<SiteNeeds, "origin">> };

export interface RulesProblem {
  code: "SETTINGS_INVALID" | "SETTINGS_FROM_NEWER_VERSION";
  issues: string[];
}

export interface AccessRules {
  current(): Promise<AccessNeeds>;
  change(change: AccessChange): Promise<Result<AccessNeeds, RulesProblem>>;
}
