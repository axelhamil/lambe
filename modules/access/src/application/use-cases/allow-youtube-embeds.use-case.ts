import { YOUTUBE_EMBED_HOSTS } from "../../domain/hosts";
import type { PermissionChange, PermissionChanges } from "../services/permission-changes";

export class AllowYoutubeEmbedsUseCase {
  public constructor(private readonly permissions: PermissionChanges) {}

  public execute(): Promise<PermissionChange> {
    return this.permissions.grant(YOUTUBE_EMBED_HOSTS);
  }
}
