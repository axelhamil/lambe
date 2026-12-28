import { Result } from "@lambe/kernel/result";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { PageSurface, SurfaceListener } from "../ports/page-surface";
import type { BlockRequests } from "./block-requests";
import type { PageBlocks } from "./page-blocks";
import type { PageVisits } from "./page-visits";

export interface PageOpeningDeps {
  surface: PageSurface;
  visits: PageVisits;
  blocks: PageBlocks;
  requests: BlockRequests;
  listener: SurfaceListener;
  failed: (error: ProviderError) => void;
}

export class PageOpening {
  private opening: Promise<Result<void, ProviderError>> | undefined;
  private refreshesFirstScan = false;
  private stopWatching = (): void => undefined;

  public constructor(private readonly deps: PageOpeningDeps) {}

  public async open(): Promise<boolean> {
    this.opening ??= this.readPage();

    const opened = await this.opening;

    if (opened.isFailure) this.deps.failed(opened.getError());

    return opened.isSuccess;
  }

  public hasStarted(): boolean {
    return this.opening !== undefined;
  }

  public isDone(): boolean {
    return this.deps.visits.hasBegun();
  }

  public refreshFirstScan(): void {
    this.refreshesFirstScan = true;
  }

  public close(): void {
    this.stopWatching();
  }

  private async readPage(): Promise<Result<void, ProviderError>> {
    const visit = await this.deps.visits.read();

    if (visit.isFailure) {
      this.opening = undefined;

      return Result.fail(visit.getError());
    }

    this.deps.visits.begin(visit.getValue());
    this.scan();
    this.stopWatching = this.deps.surface.watch(this.deps.listener);

    return Result.ok();
  }

  private scan(): void {
    this.deps.requests.add(this.deps.surface.scan());

    if (this.refreshesFirstScan) this.deps.blocks.refreshAll();

    this.refreshesFirstScan = false;
  }
}
