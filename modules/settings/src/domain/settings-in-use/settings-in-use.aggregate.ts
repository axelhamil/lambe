import { Aggregate } from "@lambe/kernel/aggregate";
import { Option } from "@lambe/kernel/option";
import type { Settings } from "../settings";
import { CaptionStyleChangedEvent } from "./events/caption-style-changed.event";
import { DotPlaceChangedEvent } from "./events/dot-place-changed.event";
import { PageViewChangedEvent } from "./events/page-view-changed.event";
import { PassageKeyChangedEvent } from "./events/passage-key-changed.event";
import { SettingsChangedEvent } from "./events/settings-changed.event";
import { TargetLanguageChangedEvent } from "./events/target-language-changed.event";
import { TranslationRecipeChangedEvent } from "./events/translation-recipe-changed.event";

const isSame = (before: unknown, after: unknown): boolean =>
  JSON.stringify(before) === JSON.stringify(after);

export class SettingsInUse extends Aggregate {
  private latest: Option<Settings> = Option.none();

  public current(): Option<Settings> {
    return this.latest;
  }

  public replaceWith(next: Settings): void {
    const previous = this.latest.toUndefined();

    if (isSame(previous, next)) return;

    this.latest = Option.some(next);
    this.recordChoices(previous, next);

    if (previous !== undefined) this.recordRecipe(previous, next);

    this.addEvent(new SettingsChangedEvent({ settings: next }));
  }

  private recordChoices(previous: Settings | undefined, next: Settings): void {
    const { target, pageView, dotPlace, passageKey, captionStyle } = next;

    if (previous?.target !== target) this.addEvent(new TargetLanguageChangedEvent({ target }));

    if (previous?.pageView !== pageView) this.addEvent(new PageViewChangedEvent({ pageView }));

    if (!isSame(previous?.dotPlace, dotPlace))
      this.addEvent(new DotPlaceChangedEvent({ dotPlace }));

    if (previous?.passageKey !== passageKey)
      this.addEvent(new PassageKeyChangedEvent({ passageKey }));

    if (!isSame(previous?.captionStyle, captionStyle))
      this.addEvent(new CaptionStyleChangedEvent({ style: captionStyle }));
  }

  private recordRecipe(previous: Settings, next: Settings): void {
    const { model } = next.provider;

    if (previous.provider.model === model && isSame(previous.glossary, next.glossary)) return;

    this.addEvent(
      new TranslationRecipeChangedEvent({
        model,
        glossary: next.glossary,
        previousGlossary: previous.glossary,
      }),
    );
  }
}
