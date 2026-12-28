import type { ComponentProps, ReactElement } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/components/tooltip";

export interface TippedProps {
  tip: string;
  side?: ComponentProps<typeof TooltipContent>["side"];
  children: ReactElement;
}

export function Tipped({ tip, side, children }: TippedProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side} className="max-w-xs">
        {tip}
      </TooltipContent>
    </Tooltip>
  );
}
