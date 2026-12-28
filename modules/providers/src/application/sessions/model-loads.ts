import type { Result } from "@lambe/kernel/result";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";

type Load = Promise<Result<void, ProviderError>>;

export class ModelLoads {
  private readonly running = new Map<string, Load>();

  public share(key: string, load: () => Load): Load {
    const running = this.running.get(key);

    if (running !== undefined) return running;

    const started = load().finally(() => this.running.delete(key));

    this.running.set(key, started);

    return started;
  }
}
