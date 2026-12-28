import { CircleAlertIcon, XIcon } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import type { UiText } from "../shell/i18n/ui-text";
import { Announcement } from "../shell/panels/announcement";
import type { NoteAction } from "../shell/panels/note";
import { failureNote } from "../shell/panels/note-content";
import { Alert, AlertDescription } from "../shell/ui/components/alert";
import { Button } from "../shell/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "../shell/ui/components/card";
import { Spinner } from "../shell/ui/components/spinner";
import type { Anchor } from "./card-place";
import type { CardLanguage, CardView } from "./card-view";
import { useCardPlace } from "./use-card-place";

export interface SelectionCardProps {
  opening: number;
  language: CardLanguage;
  isRich: boolean;
  isWriting: boolean;
  view: CardView | undefined;
  text: UiText;
  anchor(): Anchor;
  copy(translation: string): Promise<boolean>;
  replace?(translation: string): Promise<boolean>;
  retry(): void;
  openSettings(): void;
  close(): void;
}

declare module "../shell/panels/panel-kit" {
  interface PanelProps {
    "selection-card": SelectionCardProps;
  }
}

interface CardWords {
  translation?: string;
  note: string;
  announcement: string;
}

const COPIED_MS = 2000;

const TITLE_ID = "lambe-card-title";

type CardText = Pick<SelectionCardProps, "view" | "language" | "isRich" | "text">;

function wordsOf({ view, language, isRich, text }: CardText): CardWords {
  switch (view?.kind) {
    case "translating":
      return { translation: view.text, note: "", announcement: text.translate("card.translating") };
    case "translated": {
      const missing =
        view.untranslated > 0 ? text.translate("note.untranslated", `${view.untranslated}`) : "";
      const note = `${missing} ${isRich ? text.translate("card.rich") : ""}`.trim();

      return { translation: view.text, note, announcement: `${view.text} ${note}`.trim() };
    }
    case "not-replaced": {
      const note = text.translate("card.replaceFailed");

      return { translation: view.text, note, announcement: note };
    }
    case "nothing-to-translate": {
      const note = text.translate("card.nothing", language.name);

      return { note, announcement: note };
    }
    case "notice":
      return { note: view.message, announcement: view.message };
    default:
      return { note: "", announcement: "" };
  }
}

export function SelectionCardPanel(props: SelectionCardProps) {
  const { language, isWriting, view, text, anchor, retry, close } = props;
  const card = useRef<HTMLDivElement>(null);
  const [feedback, setFeedback] = useState("");
  const [copied, setCopied] = useState(false);
  const { translation, note, announcement } = wordsOf(props);
  const isReplaceable = props.replace !== undefined && view?.kind !== "not-replaced";
  const failure = view?.kind === "error" ? failureNote(view.error, props, text) : undefined;
  const busy = view?.kind === "translating";
  const shown = isWriting && busy ? undefined : translation;
  const missing = view?.kind === "translated" && view.untranslated > 0;

  useCardPlace(card, anchor);
  useLayoutEffect(() => {
    if (!isWriting) card.current?.focus({ preventScroll: true });
  }, [isWriting]);

  const copy = async (): Promise<void> => {
    if (translation === undefined) return;

    if (!(await props.copy(translation))) {
      setFeedback(text.translate("card.copyFailed"));

      return;
    }

    setFeedback("");
    setCopied(true);
    window.setTimeout(() => setCopied(false), COPIED_MS);
  };

  const replace = async (): Promise<void> => {
    if (translation === undefined || props.replace === undefined) return;

    if (await props.replace(translation)) close();
    else setFeedback(text.translate("card.replaceFailed"));
  };

  const start = (run: () => void): void => {
    card.current?.focus({ preventScroll: true });
    setFeedback("");
    run();
  };

  const remedies: NoteAction[] = missing
    ? [{ label: text.translate("failure.retry"), run: retry }]
    : (failure?.actions ?? []);

  return (
    <Card
      ref={card}
      role="dialog"
      aria-labelledby={TITLE_ID}
      tabIndex={-1}
      className="fixed w-96 max-w-[calc(100vw-1rem)] animate-in gap-4 py-4 shadow-md outline-none fade-in-0 zoom-in-95"
    >
      <CardHeader className="shrink-0 items-center gap-0 px-4">
        <CardTitle
          id={TITLE_ID}
          className="flex min-w-0 items-center gap-2 leading-normal wrap-anywhere"
        >
          <span className="first-letter:uppercase">
            {text.translate("card.title", language.name)}
          </span>
          {busy && <Spinner role="presentation" aria-label={undefined} />}
        </CardTitle>
        <CardAction className="row-span-1 self-center">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={text.translate("card.close")}
            onClick={close}
          >
            <XIcon />
          </Button>
        </CardAction>
      </CardHeader>

      {failure && (
        <CardContent className="overflow-y-auto px-4">
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertDescription className="wrap-anywhere">{failure.message}</AlertDescription>
          </Alert>
        </CardContent>
      )}

      {shown !== undefined && (
        <CardContent
          dir="auto"
          lang={language.code}
          aria-busy={busy}
          data-translation=""
          className="overflow-y-auto overscroll-contain px-4 whitespace-pre-wrap wrap-anywhere select-text"
        >
          {shown === "" ? (
            <CardDescription>{text.translate("card.translating")}</CardDescription>
          ) : (
            shown
          )}
        </CardContent>
      )}

      {(feedback || note) && (
        <CardDescription className="shrink-0 px-4 wrap-anywhere">
          {feedback || note}
        </CardDescription>
      )}

      {(shown !== undefined || remedies.length > 0) && (
        <CardFooter className="shrink-0 flex-wrap gap-2 px-4">
          {shown !== undefined && isReplaceable && (
            <Button size="sm" disabled={busy} onClick={() => void replace()}>
              {text.translate("card.replace")}
            </Button>
          )}
          {shown !== undefined && (
            <Button
              size="sm"
              variant={isReplaceable ? "outline" : "default"}
              disabled={busy}
              onClick={() => void copy()}
            >
              {text.translate(copied ? "card.copied" : "common.copy")}
            </Button>
          )}
          {remedies.map(({ label, run }, index) => (
            <Button
              key={label}
              size="sm"
              variant={failure && index === 0 ? "default" : "outline"}
              onClick={() => start(run)}
            >
              {label}
            </Button>
          ))}
        </CardFooter>
      )}

      <Announcement message={feedback || (copied ? text.translate("card.copied") : announcement)} />
    </Card>
  );
}
