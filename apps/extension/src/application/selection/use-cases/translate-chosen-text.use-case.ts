import type {
  ChooseWritingDirectionUseCase,
  WritingDirection,
  WritingPlace,
} from "@lambe/selection/application/use-cases/choose-writing-direction.use-case";
import type { TranslateSelectionUseCase } from "@lambe/selection/application/use-cases/translate-selection.use-case";
import type { SelectionView } from "@lambe/selection/domain/selection-translation/selection-view";
import type { SettingsReader } from "@lambe/settings/application/ports/settings-repository";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { loadRuntimeConfig } from "../../runtime-config";
import { chosenText } from "../chosen-text";
import type { ChosenText, ChosenTexts } from "../ports/chosen-texts";
import type { SelectionCardPort } from "../ports/selection-card";
import type { SelectionTurn } from "../sessions/selection-turn";

type Direction = Partial<WritingDirection> & Pick<WritingDirection, "to">;

export interface TranslateChosenTextDeps {
  settings: SettingsReader;
  texts: ChosenTexts;
  card: SelectionCardPort;
  chooseDirection: Pick<ChooseWritingDirectionUseCase, "execute">;
  translate: Pick<TranslateSelectionUseCase, "execute">;
  turn: SelectionTurn;
  warmUp(): void;
  readPage(): Promise<Pick<WritingPlace, "brief" | "seen">>;
  targetOr(target: LanguageCode): LanguageCode;
}

export class TranslateChosenTextUseCase {
  public constructor(private readonly deps: TranslateChosenTextDeps) {}

  public async execute(sent?: string): Promise<void> {
    const { settings, texts, card, translate, turn, warmUp, readPage, targetOr } = this.deps;

    card.close();

    const isCurrent = turn.next();
    const chosen = chosenText(texts, sent);
    const config = await loadRuntimeConfig(settings);
    const page = await readPage();
    const reading = targetOr(config.target);

    if (chosen.isFailure) {
      if (isCurrent()) card.refuse(chosen.getError(), reading);

      return;
    }

    const text = chosen.getValue();
    const { from, to } = await this.directionOf(text, { ...page, reading });

    if (!isCurrent()) return;

    card.open(text, to);
    warmUp();
    await translate.execute(
      {
        text: text.text,
        brief: page.brief,
        target: to,
        typedIn: from,
        maxConcurrency: config.provider.concurrency,
        maxSegmentsPerRequest: config.maxSegmentsPerRequest,
      },
      (view) => void this.deliver(view, text, isCurrent),
    );
  }

  private async directionOf(
    { text, isTyped, around }: ChosenText,
    place: WritingPlace,
  ): Promise<Direction> {
    return isTyped
      ? this.deps.chooseDirection.execute(text, { ...place, around })
      : { to: place.reading };
  }

  private async deliver(
    view: SelectionView,
    chosen: ChosenText,
    isCurrent: () => boolean,
  ): Promise<void> {
    const { card } = this.deps;
    const isWhole = view.kind === "translated" && view.untranslated === 0;

    if (!isWhole || !chosen.replace || !chosen.isFocused?.()) return card.render(view);

    const isReplaced = await chosen.replace(view.text);

    if (!isCurrent()) return;

    if (isReplaced) card.close();
    else card.render({ kind: "not-replaced", text: view.text });
  }
}
