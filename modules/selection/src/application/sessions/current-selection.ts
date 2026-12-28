import type { SelectionRequests } from "./selection-requests";

export class CurrentSelection {
  private requests: SelectionRequests | undefined;

  public async open(requests: SelectionRequests): Promise<void> {
    this.close();
    this.requests = requests;
    await requests.start();
  }

  public async restart(): Promise<void> {
    if (this.requests) await this.open(this.requests.again());
  }

  public close(): void {
    this.requests?.cancel();
    this.requests = undefined;
  }
}
