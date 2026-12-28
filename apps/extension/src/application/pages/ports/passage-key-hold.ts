import type { PassageKey } from "@lambe/settings/domain/pages/passage-key";

export interface PassageKeyHold {
  follow(key: PassageKey): void;
}
