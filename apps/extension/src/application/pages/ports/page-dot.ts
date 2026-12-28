import type { DotPlace } from "@lambe/settings/domain/pages/dot-place";

export interface PageDot {
  place(place: DotPlace): void;
  show(isVisible: boolean): void;
  refresh(): void;
  remindShortcut(shortcut: string): void;
}
