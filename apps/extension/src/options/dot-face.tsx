import { createFace } from "../dot/dot-face";
import type { DotStatus } from "../dot/dot-state";
import { cn } from "../ui/cn";

export interface DotFaceProps {
  status: DotStatus;
  size?: keyof typeof FACE_SIZE;
}

const FACE_SIZE = {
  actual: undefined,
  medium: "[--lambe-dot-face:3.5rem] motion-safe:data-[status=busy]:[&_.ring]:animate-orbit",
  large: "[--lambe-dot-face:8rem] [--lambe-dot-lit:1] motion-safe:[&_.ring]:animate-rise",
};

function paint(host: HTMLElement | null): void {
  host?.replaceChildren(createFace(document));
}

export function DotFace({ status, size = "actual" }: DotFaceProps) {
  return (
    <span
      ref={paint}
      data-slot="dot-face"
      data-status={status}
      className={cn(
        "shrink-0 [--lambe-dot-done:25] [--lambe-dot-ground:var(--card)]",
        FACE_SIZE[size],
      )}
    />
  );
}
