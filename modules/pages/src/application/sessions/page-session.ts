import type { Option } from "@lambe/kernel/option";
import {
  translatedView,
  translatingView,
  type ViewStateStore,
} from "@lambe/translation/application/view-state";
import {
  type ProviderError,
  providerError,
} from "@lambe/translation/domain/contract/provider-error";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { PageWriter } from "../services/page-writer";
import type { BlockRequests } from "./block-requests";
import type { PageBlocks } from "./page-blocks";
import type { PageOpening } from "./page-opening";
import type { PageVisits } from "./page-visits";
import type { PassageReading } from "./passage-reading";

export interface PageSessionDeps {
  views: ViewStateStore;
  visits: PageVisits;
  opening: PageOpening;
  blocks: PageBlocks;
  reading: PassageReading;
  requests: BlockRequests;
  writer: PageWriter;
}

function untranslatable(): ProviderError {
  return providerError("PROVIDER_BAD_RESPONSE", "The model could not translate this passage.");
}

export class PageSession {
  public constructor(private readonly deps: PageSessionDeps) {}

  public async start(): Promise<void> {
    const { opening, reading, requests, views } = this.deps;

    reading.expectTranslatedPage();
    views.set({ kind: "translating" });

    const opened = await opening.open();

    if (opened.isFailure) {
      views.set({ kind: "error", error: opened.getError() });

      return;
    }

    requests.schedule();
  }

  public async showTranslation(): Promise<void> {
    const { reading, views, visits } = this.deps;

    if (!visits.hasBegun()) return this.start();

    const wasInterrupted = views.current().kind === "error" && reading.isPageTranslated();

    if (!wasInterrupted) reading.showPage("translated");

    this.resume();
  }

  public showOriginal(): void {
    this.deps.requests.cancelAll();
    this.deps.reading.showPage("original");
    this.deps.views.set({ kind: "original" });
  }

  public resume(): void {
    const { blocks, requests, views } = this.deps;

    requests.enqueueNear();
    views.set(
      this.isComplete()
        ? translatedView(blocks.leftOriginal().length)
        : translatingView(blocks.progress()),
    );
    requests.schedule();
  }

  public restart(): void {
    const { reading, requests, views } = this.deps;

    this.startOver();
    reading.expectTranslatedPage();
    requests.enqueueNear();
    views.set({ kind: "translating" });
    requests.schedule();
  }

  public outdate(): void {
    const { blocks, opening, reading, writer } = this.deps;

    if (!opening.hasStarted()) return;

    writer.takeBack(blocks.settledBlocks());

    if (reading.isPageTranslated()) this.restart();
    else this.restartPassages();
  }

  public askPassage(id: BlockId): void {
    const { reading, requests, views } = this.deps;

    requests.reopen(id.value);
    reading.ask(id);

    if (views.current().kind === "error") this.leaveError();

    requests.schedule();
  }

  public afterDrain(failure: Option<ProviderError>): void {
    const { blocks, reading, requests, views } = this.deps;

    if (failure.isSome()) {
      this.fail(failure.unwrap());

      return;
    }

    const missed = reading.missed();

    if (missed.length > 0 && !reading.isPageTranslated()) {
      this.fail(untranslatable());

      return;
    }

    for (const key of missed) reading.answer(key);

    if (requests.hasQueued()) {
      requests.schedule();

      return;
    }

    if (this.isComplete()) views.complete(blocks.leftOriginal().length);
  }

  private restartPassages(): void {
    const { blocks, reading, views } = this.deps;
    const waiting = reading.waiting().filter(({ value }) => !blocks.isPlain(value));

    this.startOver();

    if (views.current().kind === "error") this.leaveError();

    for (const id of waiting) this.askPassage(id);
  }

  private startOver(): void {
    this.deps.requests.startOver();
    this.deps.reading.showPage("original");
    this.deps.blocks.startOver();
  }

  private leaveError(): void {
    if (this.deps.reading.isPageTranslated()) this.resume();
    else this.deps.views.set({ kind: "original" });
  }

  private isComplete(): boolean {
    return this.deps.requests.areDone() && this.deps.blocks.areAllLocated();
  }

  private fail(error: ProviderError): void {
    this.deps.reading.rest();
    this.deps.views.set({ kind: "error", error });
  }
}
