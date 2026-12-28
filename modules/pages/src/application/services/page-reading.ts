import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { PageTranslation } from "../../domain/translation/page-translation.aggregate";
import type { SurfaceView } from "../../domain/translation/surface-view";
import type { PageSurface } from "../ports/page-surface";
import type { BlockRequests } from "../sessions/block-requests";
import type { PageOpening } from "../sessions/page-opening";

export class PageReading {
  public constructor(
    private readonly page: PageTranslation,
    private readonly surface: PageSurface,
    private readonly opening: PageOpening,
    private readonly requests: BlockRequests,
  ) {}

  public showOriginal(): void {
    this.requests.cancelAll();
    this.turnTo("original");
    this.page.showOriginal();
  }

  public showTranslation(): void {
    if (!this.opening.isDone()) {
      this.page.start();

      return;
    }

    if (!this.page.wantsTranslation()) this.turnTo("translated");

    this.resume();
  }

  public resume(): void {
    this.requests.enqueueNear();
    this.page.resume(this.requests.standing());
  }

  public startOver(): void {
    this.requests.startOver();
    this.turnTo("original");
  }

  public restart(): void {
    this.startOver();
    this.page.start();
    this.requests.enqueueNear();
  }

  public askPassage(id: BlockId): void {
    this.requests.reopen(id.value);
    this.page.askPassage(id);

    if (this.page.hasFailed()) this.resume();
  }

  public async send(): Promise<void> {
    if (this.opening.isDone() || (await this.opening.open())) this.requests.schedule();
  }

  private turnTo(view: SurfaceView): void {
    this.page.forgetPassages();
    this.surface.show(view);
  }
}
