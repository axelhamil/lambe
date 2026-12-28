import { Result } from "@lambe/kernel/result";
import { glossaryEntryOf, glossarySiteOf } from "../../domain/glossary/glossary";
import type { Settings } from "../../domain/settings";
import { withChange } from "../../domain/settings-change";
import type { SettingsProblem, SettingsRepository } from "../ports/settings-repository";

export interface GlossaryTermDraft {
  term: string;
  translation: string;
  site: string;
}

export type AddGlossaryTermError = { code: "SITE_ADDRESS_INVALID" } | SettingsProblem;

export class AddGlossaryTermUseCase {
  public constructor(private readonly settings: Pick<SettingsRepository, "update">) {}

  public async execute(draft: GlossaryTermDraft): Promise<Result<Settings, AddGlossaryTermError>> {
    const site = glossarySiteOf(draft.site);

    if (site.isNone()) return Result.fail({ code: "SITE_ADDRESS_INVALID" });

    const words = { term: draft.term, translation: draft.translation, site: site.unwrap() };
    const saved = await this.settings.update((current) =>
      withChange(current, { kind: "glossary-add", entry: glossaryEntryOf(words, current.target) }),
    );

    if (saved.isFailure) return Result.fail(saved.getError());

    return Result.ok(saved.getValue());
  }
}
