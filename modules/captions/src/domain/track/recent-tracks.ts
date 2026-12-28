import { Option } from "@lambe/kernel/option";

const REMEMBERED_TRACKS = 5;

export class RecentTracks<Value> {
  private readonly entries = new Map<string, Value>();

  public get(key: string): Option<Value> {
    return Option.fromNullable(this.entries.get(key));
  }

  public remember(key: string, value: Value): void {
    this.entries.delete(key);
    this.entries.set(key, value);

    for (const oldest of this.entries.keys()) {
      if (this.entries.size <= REMEMBERED_TRACKS) return;

      this.entries.delete(oldest);
    }
  }

  public forgetAll(): void {
    this.entries.clear();
  }
}
