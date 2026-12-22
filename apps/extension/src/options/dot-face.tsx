import { createFace } from "../dot/dot-face";
import type { DotStatus } from "../dot/dot-state";

export interface DotFaceProps {
  status: DotStatus;
  size?: "actual" | "medium" | "large";
}

function paint(host: HTMLElement | null): void {
  host?.replaceChildren(createFace(document));
}

export function DotFace({ status, size = "actual" }: DotFaceProps) {
  return <span ref={paint} data-slot="dot-face" data-size={size} data-status={status} />;
}
