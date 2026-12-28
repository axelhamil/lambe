import { Trash2Icon } from "lucide-react";
import type { MouseEvent } from "react";
import { Button } from "../ui/components/button";
import { Tipped } from "./tipped";

export interface RemoveButtonProps {
  label: string;
  tip: string;
  onRemove(): void;
}

const REMOVE = "[data-remove]";

function focusNeighbour(button: HTMLElement): void {
  const row = button.closest("li");
  const neighbour = row?.nextElementSibling ?? row?.previousElementSibling;

  neighbour?.querySelector<HTMLElement>(REMOVE)?.focus();
}

export function RemoveButton({ label, tip, onRemove }: RemoveButtonProps) {
  const remove = (event: MouseEvent<HTMLButtonElement>): void => {
    focusNeighbour(event.currentTarget);
    onRemove();
  };

  return (
    <Tipped tip={tip}>
      <Button data-remove variant="ghost" size="icon-sm" aria-label={label} onClick={remove}>
        <Trash2Icon />
      </Button>
    </Tipped>
  );
}
