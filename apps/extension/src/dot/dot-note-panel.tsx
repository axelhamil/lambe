import { useLayoutEffect, useRef } from "react";
import { Notice, type NoticeProps } from "../panels/notice";
import { placeBeside } from "./placement";

export interface DotNoteProps extends NoticeProps {
  anchor(): DOMRect;
}

export function DotNotePanel({ anchor, ...notice }: DotNoteProps) {
  const note = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (note.current !== null) placeBeside(anchor(), note.current);
  });

  return (
    <div ref={note} className="fixed w-max max-w-[min(24rem,calc(100vw-4rem))]">
      <Notice {...notice} />
    </div>
  );
}
