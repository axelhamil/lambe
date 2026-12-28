import { OPTIONAL_HOSTS } from "../../domain/hosts";
import type { PermissionChange, PermissionChanges } from "../services/permission-changes";

export class ShowDotEverywhereUseCase {
  public constructor(private readonly permissions: PermissionChanges) {}

  public execute(on: boolean): Promise<PermissionChange> {
    if (on) return this.permissions.grantThenSave(OPTIONAL_HOSTS, { kind: "dot-everywhere", on });

    return this.permissions.saveThenRelease({ kind: "dot-everywhere", on }, OPTIONAL_HOSTS);
  }
}
