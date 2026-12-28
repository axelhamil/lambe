import type { EventBus } from "@lambe/kernel/event-bus";
import { DotPlaceChangedEvent } from "@lambe/settings/domain/settings-in-use/events/dot-place-changed.event";
import { PageViewChangedEvent } from "@lambe/settings/domain/settings-in-use/events/page-view-changed.event";
import { PassageKeyChangedEvent } from "@lambe/settings/domain/settings-in-use/events/passage-key-changed.event";
import { SettingsChangedEvent } from "@lambe/settings/domain/settings-in-use/events/settings-changed.event";
import { TargetLanguageChangedEvent } from "@lambe/settings/domain/settings-in-use/events/target-language-changed.event";
import { TranslationRecipeChangedEvent } from "@lambe/settings/domain/settings-in-use/events/translation-recipe-changed.event";
import { ChangePassageKeyOnPassageKeyChanged } from "./event-handlers/change-passage-key.on-passage-key-changed";
import { ChangeTargetOnTargetLanguageChanged } from "./event-handlers/change-target.on-target-language-changed";
import { ChangeViewOnPageViewChanged } from "./event-handlers/change-view.on-page-view-changed";
import { PlaceDotOnDotPlaceChanged } from "./event-handlers/place-dot.on-dot-place-changed";
import { RedrawDotOnSettingsChanged } from "./event-handlers/redraw-dot.on-settings-changed";
import { RemindShortcutOnSettingsChanged } from "./event-handlers/remind-shortcut.on-settings-changed";
import { TranslateAgainOnTranslationRecipeChanged } from "./event-handlers/translate-again.on-translation-recipe-changed";
import { TranslatePageOnSettingsChanged } from "./event-handlers/translate-page.on-settings-changed";
import type { PageDot } from "./ports/page-dot";
import type { PassageKeyHold } from "./ports/passage-key-hold";
import type { ShownPage } from "./ports/shown-page";
import type { PageRequests } from "./services/page-requests";
import type { ModeChoice } from "./sessions/mode-choice";
import type { PageVisit } from "./sessions/page-visit";

export interface FollowPageSettingsDeps {
  events: EventBus;
  visit: PageVisit;
  choice: ModeChoice;
  requests: PageRequests;
  page: ShownPage;
  dot: PageDot;
  passageHold: PassageKeyHold;
  declaredLanguage(): string;
  shortcut(): Promise<string>;
  run(reaction: Promise<void>): void;
}

export function followPageSettings(deps: FollowPageSettingsDeps): void {
  const { events, visit, choice, requests, page, dot, passageHold, run } = deps;
  const changeTarget = new ChangeTargetOnTargetLanguageChanged(visit, page);
  const changeView = new ChangeViewOnPageViewChanged(visit, page);
  const placeDot = new PlaceDotOnDotPlaceChanged(dot);
  const changePassageKey = new ChangePassageKeyOnPassageKeyChanged(passageHold);
  const translateAgain = new TranslateAgainOnTranslationRecipeChanged(visit, choice, page);
  const redrawDot = new RedrawDotOnSettingsChanged(visit, dot);
  const remindShortcut = new RemindShortcutOnSettingsChanged(visit, dot, deps.shortcut);
  const translatePage = new TranslatePageOnSettingsChanged(visit, requests, deps.declaredLanguage);

  events.subscribe(TargetLanguageChangedEvent, (event) => changeTarget.handle(event));
  events.subscribe(PageViewChangedEvent, (event) => changeView.handle(event));
  events.subscribe(DotPlaceChangedEvent, (event) => placeDot.handle(event));
  events.subscribe(PassageKeyChangedEvent, (event) => changePassageKey.handle(event));
  events.subscribe(TranslationRecipeChangedEvent, (event) => translateAgain.handle(event));
  events.subscribe(SettingsChangedEvent, (event) => redrawDot.handle(event));
  events.subscribe(SettingsChangedEvent, (event) => run(remindShortcut.handle(event)));
  events.subscribe(SettingsChangedEvent, (event) => run(translatePage.handle(event)));
}
