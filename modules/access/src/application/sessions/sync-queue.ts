export class SyncQueue {
  private running = Promise.resolve();

  public run(sync: () => Promise<void>): Promise<void> {
    this.running = this.running.then(sync);

    return this.running;
  }
}
