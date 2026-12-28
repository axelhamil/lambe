import type {
  LoadedSettings,
  SavedSettings,
  SettingsRepository,
} from "../application/ports/settings-repository";
import type { Settings } from "../domain/settings";

export class AnnouncingSettings implements SettingsRepository {
  private readonly listeners = new Set<(loaded: LoadedSettings) => void>();

  public constructor(private readonly store: SettingsRepository) {}

  public load(): Promise<LoadedSettings> {
    return this.store.load();
  }

  public save(next: Settings): Promise<SavedSettings> {
    return this.announced(this.store.save(next));
  }

  public update(change: (current: Settings) => Settings): Promise<SavedSettings> {
    return this.announced(this.store.update(change));
  }

  public subscribe(listener: (loaded: LoadedSettings) => void): () => void {
    const stop = this.store.subscribe(listener);

    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
      stop();
    };
  }

  private async announced(saving: Promise<SavedSettings>): Promise<SavedSettings> {
    const saved = await saving;

    if (saved.isSuccess) await this.announce();

    return saved;
  }

  private async announce(): Promise<void> {
    const loaded = await this.store.load();

    for (const listener of this.listeners) listener(loaded);
  }
}
