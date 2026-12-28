import { Result } from "@lambe/kernel/result";
import { patternsOf } from "../../domain/needed-access";
import { sitePatternOf } from "../../domain/patterns/site-pattern";
import { siteOriginOf } from "../../domain/site-address";
import type {
  PermissionChangeDone,
  PermissionChangeError,
  PermissionChanges,
} from "../services/permission-changes";

export type AllowSiteError = { code: "SITE_ADDRESS_INVALID" } | PermissionChangeError;

export interface SiteAllowed extends PermissionChangeDone {
  origin: string;
}

export class AllowSiteUseCase {
  public constructor(private readonly permissions: PermissionChanges) {}

  public async execute(address: string): Promise<Result<SiteAllowed, AllowSiteError>> {
    const site = siteOriginOf(address);

    if (site.isNone()) return Result.fail({ code: "SITE_ADDRESS_INVALID" });

    const origin = site.unwrap();
    const changed = await this.permissions.grantThenSave(patternsOf(sitePatternOf(origin)), {
      kind: "site-rule",
      origin,
      rule: { autoTranslate: true },
    });

    if (changed.isFailure) return Result.fail(changed.getError());

    return Result.ok({ ...changed.getValue(), origin });
  }
}
