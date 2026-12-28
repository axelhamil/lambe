import { YOUTUBE_HOSTS } from "../../domain/hosts";
import type { PermissionChange, PermissionChanges } from "../services/permission-changes";

export class SwitchYoutubeCaptionsUseCase {
  public constructor(private readonly permissions: PermissionChanges) {}

  public execute(on: boolean): Promise<PermissionChange> {
    if (on) return this.permissions.grantThenSave(YOUTUBE_HOSTS, { kind: "youtube", on });

    return this.permissions.saveThenRelease({ kind: "youtube", on }, YOUTUBE_HOSTS);
  }
}
