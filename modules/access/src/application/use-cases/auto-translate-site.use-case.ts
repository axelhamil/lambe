import { isGranted } from "../../domain/patterns/match-pattern";
import { sitePatternOf } from "../../domain/patterns/site-pattern";
import type { AccessRules } from "../ports/access-rules";
import type { HostAccess } from "../ports/host-access";

export interface AutoTranslateSiteDeps {
  rules: AccessRules;
  access: Pick<HostAccess, "granted">;
  askInSettings(origin: string): Promise<void>;
}

export class AutoTranslateSiteUseCase {
  public constructor(private readonly deps: AutoTranslateSiteDeps) {}

  public async execute(origin: string): Promise<void> {
    if (!(await this.isAllowed(origin))) return this.deps.askInSettings(origin);

    const saved = await this.deps.rules.change({
      kind: "site-rule",
      origin,
      rule: { autoTranslate: true },
    });

    if (saved.isFailure)
      console.warn("Lambë could not translate this site on its own.", saved.getError().code);
  }

  private async isAllowed(origin: string): Promise<boolean> {
    const { consentAt } = await this.deps.rules.current();
    const granted = await this.deps.access.granted();

    return (
      consentAt !== undefined &&
      sitePatternOf(origin)
        .filter((pattern) => isGranted(granted, pattern))
        .isSome()
    );
  }
}
