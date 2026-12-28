import { patternsOf } from "../../domain/needed-access";
import { sitePatternOf } from "../../domain/patterns/site-pattern";
import type { PermissionChange, PermissionChanges } from "../services/permission-changes";

export class RemoveSiteUseCase {
  public constructor(private readonly permissions: PermissionChanges) {}

  public execute(origin: string): Promise<PermissionChange> {
    return this.permissions.saveThenRelease(
      { kind: "site-rule", origin, rule: { autoTranslate: false, hideBubble: false } },
      patternsOf(sitePatternOf(origin)),
    );
  }
}
