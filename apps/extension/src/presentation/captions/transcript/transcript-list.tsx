import type { Transcript, TranscriptStatus } from "@lambe/captions/domain/export/transcript";
import {
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { MessageKey } from "../../shell/i18n/t";
import type { UiText } from "../../shell/i18n/ui-text";
import { Button } from "../../shell/ui/components/button";
import { HOUR_MS } from "./clock";
import type { FoundLine } from "./transcript-found";
import { rowAfterKey } from "./transcript-keys";
import { TranscriptRow } from "./transcript-row";
import { focusRow, glideToCurrent, isCurrentShown, settleOnCurrent } from "./transcript-scroll";

export interface TranscriptListProps {
  scroller: RefObject<HTMLOListElement | null>;
  transcript: Transcript;
  found: FoundLine[];
  query: string;
  current: number;
  moves: number;
  text: UiText;
  onSeek(ms: number): void;
}

const STATUS_NOTE: Partial<Record<TranscriptStatus, MessageKey>> = {
  pending: "youtube.transcript.pending",
  missed: "youtube.transcript.missed",
};

function rowOf(target: EventTarget): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>("li") : null;
}

function indexOf(target: EventTarget): number {
  return Number(rowOf(target)?.dataset.index ?? -1);
}

export function TranscriptList(props: TranscriptListProps) {
  const { scroller, transcript, found, query, current, moves, text, onSeek } = props;
  const [following, setFollowing] = useState(true);
  const [focused, setFocused] = useState<number>();
  const followed = following && query === "";
  const followedNow = useRef(followed);
  const wanted = focused ?? Math.max(0, current);
  const tabStop = found.some(({ index }) => index === wanted) ? wanted : found[0]?.index;
  const hours = (transcript.lines.at(-1)?.startMs ?? 0) >= HOUR_MS;
  const isFollowed = (): boolean => followedNow.current;

  useLayoutEffect(() => {
    followedNow.current = followed;

    return () => {
      followedNow.current = false;
    };
  }, [followed]);

  useEffect(() => {
    if (scroller.current !== null && followedNow.current && current >= 0)
      glideToCurrent(scroller.current, () => followedNow.current);
  }, [scroller, current]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: new sentences may push the current one out of sight
  useLayoutEffect(() => {
    if (scroller.current !== null && !isCurrentShown(scroller.current))
      settleOnCurrent(scroller.current, () => followedNow.current);
  }, [scroller, transcript.lines]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the list settles again each time it moves on the page
  useLayoutEffect(() => {
    if (scroller.current === null) return;

    if (query === "") settleOnCurrent(scroller.current, () => followedNow.current);
    else scroller.current.scrollTop = 0;
  }, [scroller, query, moves]);

  const stopFollowing = (): void => setFollowing(false);

  const onClick = (event: MouseEvent): void => {
    const line = transcript.lines[indexOf(event.target)];

    if (line === undefined) return;

    setFollowing(true);
    onSeek(line.startMs);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    const next = rowAfterKey(event.key, rowOf(event.target), event.currentTarget);

    if (next === undefined) return;

    event.preventDefault();
    focusRow(next);
  };

  const onFocus = (event: FocusEvent): void => {
    const index = indexOf(event.target);

    setFocused(index);

    if (index !== current) stopFollowing();
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (event.target === event.currentTarget || event.button === 1) stopFollowing();
  };

  const resume = (): void => {
    const row = scroller.current?.querySelector<HTMLElement>(`[data-index="${current}"]`);

    setFocused(undefined);
    setFollowing(true);
    followedNow.current = true;
    row?.querySelector("button")?.focus({ preventScroll: true });

    if (scroller.current !== null) settleOnCurrent(scroller.current, isFollowed);
  };

  return (
    <div className="relative min-h-0 flex-1">
      <ol
        ref={scroller}
        aria-label={text.translate("youtube.transcript.list")}
        className="relative h-full overflow-x-hidden overflow-y-auto overscroll-contain py-2 [scrollbar-width:thin]"
        onClick={onClick}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        onBlur={() => setFocused(undefined)}
        onPointerDown={onPointerDown}
        onWheel={stopFollowing}
        onTouchMove={stopFollowing}
      >
        {found.map(({ index, line, matches }) => {
          const note = STATUS_NOTE[line.status];

          return (
            <TranscriptRow
              key={index}
              index={index}
              startMs={line.startMs}
              words={line.text}
              unfinished={note !== undefined}
              language={
                (line.status === "translated" ? transcript.target : transcript.source).value
              }
              note={note && text.translate(note)}
              matches={matches}
              current={index === current}
              tabbable={index === tabStop}
              hours={hours}
            />
          );
        })}
      </ol>
      {!following && query === "" && current >= 0 && (
        <Button
          size="sm"
          data-resume=""
          className="absolute inset-x-0 bottom-3 mx-auto w-fit animate-in shadow-md fade-in-0 slide-in-from-bottom-1"
          onClick={resume}
        >
          {text.translate("youtube.transcript.resume")}
        </Button>
      )}
    </div>
  );
}
