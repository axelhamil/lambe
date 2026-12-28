import type { CaptionViewState as ViewState } from "@lambe/captions/application/caption-view-state";
import type { CaptionFileFormat } from "@lambe/captions/domain/export/caption-file";
import type { Transcript } from "@lambe/captions/domain/export/transcript";
import { SearchIcon, XIcon } from "lucide-react";
import { type KeyboardEvent, useLayoutEffect, useRef, useState } from "react";
import type { UiText } from "../../shell/i18n/ui-text";
import { Button } from "../../shell/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "../../shell/ui/components/card";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "../../shell/ui/components/input-group";
import { TranscriptExport } from "./transcript-export";
import { createLineSearch } from "./transcript-found";
import { TranscriptList } from "./transcript-list";
import { TranscriptMessage } from "./transcript-message";
import { focusRow } from "./transcript-scroll";
import { emptyView, exportView, footerView, type TranscriptActions } from "./transcript-state";

export interface TranscriptEvents extends TranscriptActions {
  onSeek(ms: number): void;
  download(format: CaptionFileFormat): void;
}

export interface TranscriptViewProps {
  state: ViewState | undefined;
  transcript: Transcript | undefined;
  current: number;
  moves: number;
  search: string;
  events: TranscriptEvents;
  text: UiText;
  onSearch(search: string): void;
  onClose(): void;
}

declare module "../../shell/panels/panel-kit" {
  interface PanelProps {
    transcript: TranscriptViewProps;
  }
}

const EMPTY = "grid flex-1 content-center justify-items-center gap-3 overflow-auto p-6 text-center";

function listKey({ videoId, source, target, lines }: Transcript): string {
  return [videoId.value, source.value, target.value, lines.length].join(" ");
}

export function TranscriptView(props: TranscriptViewProps) {
  const { state, transcript, current, moves, search, events, text, onSearch, onClose } = props;
  const [asked, setAsked] = useState<CaptionFileFormat>();
  const [findLines] = useState(createLineSearch);
  const field = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLOListElement>(null);
  const query = search.trim();
  const found = transcript === undefined ? [] : findLines(transcript.lines, query);
  const searching = transcript !== undefined && query !== "";
  const nothing = searching && found.length === 0;
  const partial = transcript?.lines.some(({ status }) => status === "pending") === true;

  useLayoutEffect(() => field.current?.focus({ preventScroll: true }), []);

  const onFieldKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== "ArrowDown" && event.key !== "Enter") return;

    event.preventDefault();

    const row = scroller.current?.querySelector("button[tabindex='0']")?.closest<HTMLElement>("li");

    if (row) focusRow(row);
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") return;

    event.preventDefault();

    if (asked !== undefined) setAsked(undefined);
    else if (event.target === field.current && search !== "") onSearch("");
    else onClose();
  };

  return (
    <Card className="h-full gap-0 overflow-hidden py-0 shadow-none" onKeyDown={onKeyDown}>
      <CardHeader className="shrink-0 items-center gap-2 border-b p-3 [.border-b]:pb-3">
        <CardTitle role="heading" aria-level={2} className="text-base leading-normal">
          {text.translate("youtube.transcript.title")}
        </CardTitle>
        <CardAction className="row-span-1 self-center">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={text.translate("youtube.transcript.close")}
            onClick={onClose}
          >
            <XIcon />
          </Button>
        </CardAction>
        <InputGroup role="presentation" className="col-span-full">
          <InputGroupInput
            ref={field}
            type="search"
            autoComplete="off"
            spellCheck={false}
            placeholder={text.translate("youtube.transcript.search")}
            aria-label={text.translate("youtube.transcript.search")}
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            onKeyDown={onFieldKeyDown}
          />
          <InputGroupAddon role="presentation">
            <SearchIcon />
          </InputGroupAddon>
        </InputGroup>
        <p
          role="status"
          className="col-span-full text-xs text-muted-foreground empty:hidden"
          data-found=""
        >
          {searching &&
            !nothing &&
            text.translate("youtube.transcript.found", text.number(found.length))}
        </p>
      </CardHeader>

      {transcript !== undefined && !nothing && (
        <TranscriptList
          key={listKey(transcript)}
          scroller={scroller}
          transcript={transcript}
          found={found}
          query={query}
          current={current}
          moves={moves}
          text={text}
          onSeek={events.onSeek}
        />
      )}

      {nothing && (
        <CardContent data-empty="" className={EMPTY}>
          <TranscriptMessage
            view={{
              message: text.translate(
                partial ? "youtube.transcript.notFoundYet" : "youtube.transcript.notFound",
              ),
            }}
          />
        </CardContent>
      )}

      {transcript === undefined && state !== undefined && (
        <CardContent data-empty="" className={EMPTY}>
          <TranscriptMessage view={emptyView(state, events, text)} />
        </CardContent>
      )}

      {transcript !== undefined && state !== undefined && (
        <CardFooter className="shrink-0 flex-col items-stretch gap-3 border-t p-3 [.border-t]:pt-3">
          {asked === undefined && (
            <div data-footer="" className="flex flex-wrap items-center justify-between gap-2">
              <TranscriptMessage view={footerView(state, transcript, events, text)} />
            </div>
          )}
          <TranscriptExport
            view={exportView(state, transcript)}
            asked={asked}
            text={text}
            onAsk={setAsked}
            download={events.download}
            translateAll={events.translateAll}
          />
        </CardFooter>
      )}
    </Card>
  );
}
