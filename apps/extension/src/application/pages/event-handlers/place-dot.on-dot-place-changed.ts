import type { DotPlaceChangedEvent } from "@lambe/settings/domain/settings-in-use/events/dot-place-changed.event";
import type { PageDot } from "../ports/page-dot";

export class PlaceDotOnDotPlaceChanged {
  public constructor(private readonly dot: Pick<PageDot, "place">) {}

  public handle({ payload }: DotPlaceChangedEvent): void {
    this.dot.place(payload.dotPlace);
  }
}
