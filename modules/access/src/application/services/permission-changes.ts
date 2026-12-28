import { Result } from "@lambe/kernel/result";
import { type KeptReason, releasePlan } from "../../domain/needed-access";
import type { AccessChange, AccessRules, RulesProblem } from "../ports/access-rules";
import type { HostAccess } from "../ports/host-access";

export type PermissionChangeError = { code: "PERMISSION_DENIED" } | RulesProblem;

export interface PermissionChangeDone {
  kept: KeptReason[];
}

export type PermissionChange = Result<PermissionChangeDone, PermissionChangeError>;

export class PermissionChanges {
  public constructor(
    private readonly rules: AccessRules,
    private readonly access: HostAccess,
  ) {}

  public async grant(origins: string[]): Promise<PermissionChange> {
    const granted = await this.access.request(origins);

    if (!granted) return Result.fail({ code: "PERMISSION_DENIED" });

    return Result.ok({ kept: [] });
  }

  public async grantThenSave(origins: string[], change: AccessChange): Promise<PermissionChange> {
    const granted = await this.grant(origins);

    if (granted.isFailure) return granted;

    const saved = await this.rules.change(change);

    if (saved.isFailure) return Result.fail(saved.getError());

    return granted;
  }

  public async saveThenRelease(change: AccessChange, origins: string[]): Promise<PermissionChange> {
    const saved = await this.rules.change(change);

    if (saved.isFailure) return Result.fail(saved.getError());

    const { removed, kept } = releasePlan(origins, saved.getValue());

    if (removed.length > 0) await this.access.remove(removed);

    return Result.ok({ kept });
  }
}
