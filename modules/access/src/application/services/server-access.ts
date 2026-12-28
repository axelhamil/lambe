import { Result } from "@lambe/kernel/result";
import { isGranted } from "../../domain/patterns/match-pattern";
import { remotePatternOf } from "../../domain/patterns/site-pattern";
import type { HostAccess } from "../ports/host-access";

export interface OriginDenied {
  code: "ORIGIN_DENIED";
  origin: string;
}

export class ServerAccess {
  public constructor(private readonly access: Pick<HostAccess, "granted" | "request">) {}

  public async open(baseUrl: string): Promise<Result<void, OriginDenied>> {
    const pattern = remotePatternOf(baseUrl);

    if (pattern.isNone()) return Result.ok();

    const origin = pattern.unwrap();
    const granted = await this.access.request([origin]);

    if (!granted) return Result.fail({ code: "ORIGIN_DENIED", origin });

    return Result.ok();
  }

  public async isOpen(baseUrl: string): Promise<boolean> {
    const granted = await this.access.granted();

    return remotePatternOf(baseUrl)
      .map((pattern) => isGranted(granted, pattern))
      .unwrapOr(true);
  }
}
