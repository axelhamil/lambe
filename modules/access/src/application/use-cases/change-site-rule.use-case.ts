import type { SiteNeeds } from "../../domain/access-needs";
import { patternsOf } from "../../domain/needed-access";
import { sitePatternOf } from "../../domain/patterns/site-pattern";
import type { PermissionChange, PermissionChanges } from "../services/permission-changes";

export class ChangeSiteRuleUseCase {
  public constructor(private readonly permissions: PermissionChanges) {}

  public execute({ origin, autoTranslate, hideBubble }: SiteNeeds): Promise<PermissionChange> {
    const patterns = patternsOf(sitePatternOf(origin));
    const change = {
      kind: "site-rule",
      origin,
      rule: { autoTranslate, hideBubble },
    } as const;

    if (autoTranslate || hideBubble) return this.permissions.grantThenSave(patterns, change);

    return this.permissions.saveThenRelease(change, patterns);
  }
}
