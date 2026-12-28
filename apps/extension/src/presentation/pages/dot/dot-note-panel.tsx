import { useLayoutEffect, useRef } from "react";
import { placeBeside } from "../../shell/page/placement";
import { Notice, type NoticeProps } from "../../shell/panels/notice";

export interface DotNoteProps extends NoticeProps {
  anchor(): DOMRect;
}

declare module "../../shell/panels/panel-kit" {
  interface PanelProps {
    "dot-note": DotNoteProps;
  }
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
