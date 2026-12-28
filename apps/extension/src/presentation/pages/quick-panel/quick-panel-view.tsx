import type { PageView } from "@lambe/settings/domain/pages/page-view";
import { isShowingTranslation } from "@lambe/translation/domain/state/view-state";
import { EyeOffIcon, PanelTopIcon, SettingsIcon } from "lucide-react";
import { type PointerEvent, useId, useLayoutEffect, useRef, useState } from "react";
import type { UiText } from "../../shell/i18n/ui-text";
import { placeBeside } from "../../shell/page/placement";
import { Button } from "../../shell/ui/components/button";
import { Card, CardContent, CardFooter } from "../../shell/ui/components/card";
import { Field, FieldLabel } from "../../shell/ui/components/field";
import { Separator } from "../../shell/ui/components/separator";
import { Switch } from "../../shell/ui/components/switch";
import { LabeledRow } from "../../shell/ui/labeled-row";
import { type Choice, SingleChoice } from "../../shell/ui/single-choice";
import { firstTabStop } from "../../shell/ui/tab-stops";
import { LanguagePicker } from "./language-picker";
import { ModelRow } from "./model-row";
import { PanelProblem } from "./panel-problem";
import type { QuickPanelActions, QuickPanelState } from "./quick-panel-state";

export interface QuickPanelViewProps {
  state: QuickPanelState;
  actions: QuickPanelActions;
  text: UiText;
  anchor(): DOMRect;
}

declare module "../../shell/panels/panel-kit" {
  interface PanelProps {
    "quick-panel": QuickPanelViewProps;
  }
}

type ShownView = PageView | "original";

function viewChoices(text: UiText, offersBilingual: boolean): Choice<ShownView>[] {
  const translation = text.translate("panel.viewTranslation");
  const bilingual = text.translate("panel.viewBilingual");
  const original = text.translate("panel.viewOriginal");

  const choices: Choice<ShownView>[] = [
    { value: "translation", name: translation, face: translation },
    { value: "bilingual", name: bilingual, face: bilingual },
    { value: "original", name: original, face: original },
  ];

  return choices.filter(({ value }) => offersBilingual || value !== "bilingual");
}

export function QuickPanelView({ state, actions, text, anchor }: QuickPanelViewProps) {
  const card = useRef<HTMLDivElement>(null);
  const [choosingLanguage, setChoosingLanguage] = useState(false);
  const autoTranslateId = useId();
  const failed = state.view.kind === "error";
  const shown: ShownView = isShowingTranslation(state.view) ? state.pageView : "original";
  const translateTo = text.translate("panel.translateTo");
  const viewLabel = text.translate("panel.view");

  useLayoutEffect(() => {
    if (card.current !== null) firstTabStop(card.current)?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    if (card.current === null) return;

    const root = card.current.getRootNode();

    placeBeside(anchor(), card.current);

    if (root instanceof ShadowRoot && root.activeElement === null)
      card.current.focus({ preventScroll: true });
  });

  const closeLanguages = ({ target }: PointerEvent): void => {
    if (target instanceof Node && card.current?.contains(target)) setChoosingLanguage(false);
  };

  const chooseView = (view: ShownView): void => {
    if (view === shown) return;

    if (view === "original") actions.toggleView();
    else actions.chooseView(view);
  };

  return (
    <Card
      ref={card}
      role="dialog"
      aria-label={text.translate("panel.label")}
      tabIndex={-1}
      className="fixed max-h-[calc(100dvh-1rem)] w-80 max-w-[calc(100vw-1rem)] animate-in gap-3 overflow-y-auto py-3 shadow-md outline-none select-none fade-in-0 zoom-in-95"
      onPointerDownCapture={closeLanguages}
    >
      <CardContent className="grid gap-3 px-3">
        <PanelProblem
          view={state.view}
          model={state.model}
          events={actions}
          text={text}
          copy={actions.copy}
        />

        <LabeledRow label={text.translate("panel.pageLanguage")}>
          <span>
            {state.pageLanguage
              .map(({ value }) => text.language(value))
              .unwrapOr(text.translate("panel.unknownLanguage"))}
          </span>
        </LabeledRow>

        <LabeledRow label={translateTo}>
          <LanguagePicker
            label={translateTo}
            target={state.target}
            languages={state.languages}
            open={choosingLanguage}
            text={text}
            onOpenChange={setChoosingLanguage}
            onChoose={actions.translateTo}
            onMore={actions.chooseLanguage}
          />
        </LabeledRow>

        {!failed && (
          <LabeledRow label={viewLabel}>
            <SingleChoice
              label={viewLabel}
              value={shown}
              choices={viewChoices(text, state.offersBilingual)}
              onChoose={chooseView}
            />
          </LabeledRow>
        )}

        {!failed && state.menusLeftOut && (
          <Button variant="outline" size="sm" onClick={actions.translateMenus}>
            <PanelTopIcon />
            {text.translate("panel.translateMenus")}
          </Button>
        )}

        <ModelRow
          model={state.model}
          mode={state.mode}
          remakesPage={failed || shown !== "original"}
          text={text}
          onChoose={actions.chooseMode}
          copy={actions.copy}
        />

        <Separator />

        <Field orientation="horizontal">
          <FieldLabel htmlFor={autoTranslateId}>{text.translate("panel.autoTranslate")}</FieldLabel>
          <Switch
            id={autoTranslateId}
            checked={state.autoTranslate}
            onCheckedChange={actions.autoTranslateSite}
          />
        </Field>
      </CardContent>

      <CardFooter className="flex-wrap justify-between gap-1 px-1">
        <Button variant="ghost" size="sm" onClick={actions.hideOnSite}>
          <EyeOffIcon />
          {text.translate("panel.hideOnSite")}
        </Button>
        <Button variant="ghost" size="sm" onClick={actions.openSettings}>
          <SettingsIcon />
          {text.translate("panel.settings")}
        </Button>
      </CardFooter>
    </Card>
  );
}
