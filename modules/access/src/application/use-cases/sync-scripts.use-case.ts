import { registrationChanges } from "../../domain/registrations/registration-changes";
import { desiredRegistrations } from "../../domain/registrations/registrations";
import type { AccessRules } from "../ports/access-rules";
import type { HostAccess } from "../ports/host-access";
import type { ScriptRegistrar } from "../ports/script-registrar";
import type { SyncQueue } from "../sessions/sync-queue";

export interface SyncScriptsDeps {
  rules: Pick<AccessRules, "current">;
  access: Pick<HostAccess, "granted">;
  registrar: ScriptRegistrar;
  queue: SyncQueue;
}

const ATTEMPTS = 2;

export class SyncScriptsUseCase {
  public constructor(private readonly deps: SyncScriptsDeps) {}

  public execute(): Promise<void> {
    return this.deps.queue.run(() => this.attempt(ATTEMPTS));
  }

  private async attempt(remaining: number): Promise<void> {
    try {
      await this.converge();
    } catch (cause) {
      if (remaining > 1) return this.attempt(remaining - 1);

      console.warn("Lambë could not sync its content scripts.", cause);
    }
  }

  private async converge(): Promise<void> {
    const { rules, access, registrar } = this.deps;
    const [needs, granted, registered] = await Promise.all([
      rules.current(),
      access.granted(),
      registrar.registered(),
    ]);
    const { stale, changed, added } = registrationChanges(
      registered,
      desiredRegistrations(needs, granted),
    );

    if (stale.length > 0) await registrar.unregister(stale);

    if (changed.length > 0) await registrar.update(changed);

    if (added.length > 0) await registrar.register(added);
  }
}
