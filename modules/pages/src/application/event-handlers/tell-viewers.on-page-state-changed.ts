import type { PageViewers } from "../sessions/page-viewers";

export class TellViewersOnPageStateChanged {
  public constructor(private readonly viewers: PageViewers) {}

  public handle(): void {
    this.viewers.tellState();
  }
}
