import { YOUTUBE_EMBED_HOSTS, YOUTUBE_HOSTS, YOUTUBE_MATCHES } from "@lambe/access/domain/hosts";
import { isGranted } from "@lambe/access/domain/registrations/registrations";
import type { Settings } from "@lambe/settings/domain/settings";
import {
  type Change,
  grantThenSave,
  type PermissionDeps,
  saveThenRelease,
  type ToggleState,
  toggleState,
} from "./permission-change";

export function youtubeState(settings: Settings, granted: string[]): ToggleState {
  return toggleState(settings.youtube, granted, YOUTUBE_MATCHES);
}

export function lacksEmbeds(settings: Settings, granted: string[]): boolean {
  const { on, permissionMissing } = youtubeState(settings, granted);

  return on && !permissionMissing && !YOUTUBE_EMBED_HOSTS.every((host) => isGranted(granted, host));
}

export function youtubeModel(deps: PermissionDeps) {
  const setEnabled = (on: boolean): Promise<Change> => {
    if (on) {
      return grantThenSave(deps, YOUTUBE_HOSTS, (current) => ({ ...current, youtube: true }));
    }

    return saveThenRelease(deps, (current) => ({ ...current, youtube: false }), YOUTUBE_HOSTS);
  };

  const allowEmbeds = (): Promise<Change> =>
    grantThenSave(deps, YOUTUBE_EMBED_HOSTS, (current) => current);

  return { setEnabled, allowEmbeds };
}
