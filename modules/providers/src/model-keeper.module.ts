import type { DebugLog } from "@lambe/translation/application/ports/debug-log";
import type { RuntimePort } from "@lambe/translation/application/ports/runtime-port";
import type { LeaseStore } from "./application/ports/lease-store";
import { LeaseReview, type LeaseReviewDeps } from "./application/services/lease-review";
import { LeaseWork } from "./application/sessions/lease-work";
import { ModelLoads } from "./application/sessions/model-loads";
import { CloseTabUseCase } from "./application/use-cases/close-tab.use-case";
import { NoteModelUseUseCase } from "./application/use-cases/note-model-use.use-case";
import { OpenTabUseCase } from "./application/use-cases/open-tab.use-case";
import { PrepareModelUseCase } from "./application/use-cases/prepare-model.use-case";
import { ReviewModelsUseCase } from "./application/use-cases/review-models.use-case";
import { RunOnModelUseCase } from "./application/use-cases/run-on-model.use-case";
import { ModelLeases } from "./domain/model-lease/model-leases.aggregate";

export interface ModelKeeperDeps extends LeaseReviewDeps {
  leases: LeaseStore;
  log: DebugLog;
}

export interface ModelKeeper {
  prepareModel: PrepareModelUseCase;
  runOnModel: RunOnModelUseCase;
  noteModelUse: NoteModelUseUseCase;
  reviewModels: ReviewModelsUseCase;
  followTab(port: Pick<RuntimePort, "onDisconnect">): void;
  whenIdle(): Promise<void>;
}

export function createModelKeeper(deps: ModelKeeperDeps): ModelKeeper {
  const leases = new ModelLeases();
  const work = new LeaseWork(leases, deps.leases, deps.log);
  const review = new LeaseReview(leases, work, deps);
  const openTab = new OpenTabUseCase(leases, review);
  const closeTab = new CloseTabUseCase(leases, review);

  return {
    prepareModel: new PrepareModelUseCase({
      leases,
      loads: new ModelLoads(),
      work,
      review,
      memoryOf: deps.memoryOf,
      now: deps.now,
      pause: deps.pause,
    }),
    runOnModel: new RunOnModelUseCase(leases, review),
    noteModelUse: new NoteModelUseUseCase(leases, work, deps),
    reviewModels: new ReviewModelsUseCase(review),
    followTab(port) {
      port.onDisconnect.addListener(() => closeTab.execute());
      openTab.execute();
    },
    whenIdle: () => work.whenIdle(),
  };
}
