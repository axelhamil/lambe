import { YOUTUBE_EMBED_HOSTS } from "../../domain/hosts";
import type { PermissionChange, PermissionChanges } from "../services/permission-changes";

export class AllowYoutubeEmbedsUseCase {
  public constructor(private readonly permissions: PermissionChanges) {}

  public execute(): Promise<PermissionChange> {
    return this.permissions.grantThenSave(YOUTUBE_EMBED_HOSTS, { kind: "youtube", on: true });
  }
}
