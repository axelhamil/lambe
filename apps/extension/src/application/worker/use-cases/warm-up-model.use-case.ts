import type { WorkerHost } from "../sessions/worker-host";

export class WarmUpModelUseCase {
  public constructor(private readonly host: WorkerHost) {}

  public async execute(): Promise<void> {
    const worker = await this.host.current();

    if (worker.isSuccess) await worker.getValue().warmUp();
  }
}
