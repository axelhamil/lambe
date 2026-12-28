import type { TextMatch } from "@lambe/captions/domain/export/transcript-search";
import { memo, type ReactNode } from "react";
import { cn } from "../../shell/ui/cn";
import { Button } from "../../shell/ui/components/button";
import { clockOf } from "./clock";

export interface TranscriptRowProps {
  index: number;
  startMs: number;
  words: string;
  unfinished: boolean;
  language: string;
  note: string | undefined;
  matches: TextMatch[] | undefined;
  current: boolean;
  tabbable: boolean;
  hours: boolean;
}

function highlighted(words: string, matches: TextMatch[]): ReactNode[] {
  const parts = matches.flatMap(({ start, end }, index) => [
    words.slice(matches[index - 1]?.end ?? 0, start),
    <mark key={start} className="rounded-sm bg-primary/20 text-inherit">
      {words.slice(start, end)}
    </mark>,
  ]);

  return [...parts, words.slice(matches.at(-1)?.end ?? 0)];
}

export const TranscriptRow = memo(function TranscriptRow(props: TranscriptRowProps) {
  const { index, startMs, words, unfinished, language, note, matches, current, tabbable, hours } =
    props;

  return (
    <li
      data-index={index}
      className="[contain-intrinsic-height:auto_3.25rem] [content-visibility:auto]"
    >
      <Button
        variant="ghost"
        tabIndex={tabbable ? 0 : -1}
        aria-current={current ? "true" : undefined}
        aria-description={note}
        title={note}
        className="h-auto w-full items-stretch justify-start gap-2 rounded-none px-0 py-0 pr-3 text-left font-normal whitespace-normal focus-visible:ring-inset aria-[current]:bg-accent"
      >
        <time
          className={cn(
            "shrink-0 py-1.5 text-right text-xs leading-5 tabular-nums",
            hours ? "w-[8ch]" : "w-[6ch]",
            !current && "text-muted-foreground",
          )}
        >
          {clockOf(startMs)}
        </time>
        <span
          data-words=""
          dir="auto"
          lang={language}
          className={cn(
            "min-w-0 flex-1 border-s-2 py-1.5 ps-3 text-start wrap-anywhere",
            unfinished && "border-dotted text-muted-foreground",
            current && "border-primary",
          )}
        >
          {matches === undefined ? words : highlighted(words, matches)}
        </span>
      </Button>
    </li>
  );
});
