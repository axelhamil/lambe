import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import { z } from "zod/mini";
import type {
  LoadedSettings,
  SavedSettings,
  SettingsProblem,
  SettingsRepository,
} from "../../application/ports/settings-repository";
import {
  defaultSettings,
  SETTINGS_VERSION,
  type Settings,
  settingsSchema,
} from "../../domain/settings";

export const SETTINGS_KEY = "lambe:settings";

export type StorageChanges = Record<string, { newValue?: unknown }>;

type ChangesListener = (changes: StorageChanges) => void;

export interface SettingsArea {
  get(keys: string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  onChanged: {
    addListener(listener: ChangesListener): void;
    removeListener(listener: ChangesListener): void;
  };
}

const versionSchema = z.object({ version: z.int().check(z.nonnegative()) });

function issuesOf(error: z.core.$ZodError): string[] {
  return error.issues.map(
    (issue) => `${issue.path.map(String).join(".") || "settings"}: ${issue.message}`,
  );
}

function invalid(error: z.core.$ZodError): SettingsProblem {
  return { code: "SETTINGS_INVALID", issues: issuesOf(error) };
}

export class SettingsStore implements SettingsRepository {
  private readonly defaults: Settings;

  public constructor(
    private readonly area: SettingsArea,
    uiLanguage: string,
  ) {
    this.defaults = defaultSettings(uiLanguage);
  }

  public async load(): Promise<LoadedSettings> {
    return this.resolve(await this.read());
  }

  public save(next: Settings): Promise<SavedSettings> {
    return navigator.locks.request(SETTINGS_KEY, () => this.write(next));
  }

  public update(change: (current: Settings) => Settings): Promise<SavedSettings> {
    return navigator.locks.request(SETTINGS_KEY, async () => {
      const { settings, problem } = await this.load();

      if (problem.isSome()) return Result.fail(problem.unwrap());

      return this.write(change(settings));
    });
  }

  private async write(next: Settings): Promise<SavedSettings> {
    const parsed = settingsSchema.safeParse(next);

    if (!parsed.success) return Result.fail(invalid(parsed.error));

    await this.area.set({ [SETTINGS_KEY]: parsed.data });

    return Result.ok(parsed.data);
  }

  public subscribe(listener: (loaded: LoadedSettings) => void): () => void {
    const onChanged: ChangesListener = (changes) => {
      if (!Object.hasOwn(changes, SETTINGS_KEY)) return;

      listener(this.resolve(changes[SETTINGS_KEY]?.newValue));
    };

    this.area.onChanged.addListener(onChanged);

    return () => this.area.onChanged.removeListener(onChanged);
  }

  private async read(): Promise<unknown> {
    try {
      const items = await this.area.get([SETTINGS_KEY]);

      return items[SETTINGS_KEY];
    } catch {
      return undefined;
    }
  }

  private resolve(raw: unknown): LoadedSettings {
    if (raw === undefined) return this.clean(this.defaults);

    const version = versionSchema.safeParse(raw);

    if (!version.success) return this.withProblem(invalid(version.error));

    const from = version.data.version;

    if (from > SETTINGS_VERSION) {
      return this.withProblem({
        code: "SETTINGS_FROM_NEWER_VERSION",
        issues: [`version: ${from} is newer than ${SETTINGS_VERSION}`],
      });
    }

    const parsed = settingsSchema.safeParse(raw);

    if (!parsed.success) return this.withProblem(invalid(parsed.error));

    return this.clean(parsed.data);
  }

  private withProblem(problem: SettingsProblem): LoadedSettings {
    return { settings: this.defaults, problem: Option.some(problem) };
  }

  private clean(settings: Settings): LoadedSettings {
    return { settings, problem: Option.none() };
  }
}
