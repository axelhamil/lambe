import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { ChevronDownIcon } from "lucide-react";
import { type FocusEvent, type KeyboardEvent, useRef } from "react";
import type { UiText } from "../../shell/i18n/ui-text";
import { itemAfterKey } from "../../shell/ui/arrow-keys";
import { Button } from "../../shell/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../shell/ui/components/dropdown-menu";

export interface LanguagePickerProps {
  label: string;
  target: LanguageCode;
  languages: LanguageCode[];
  open: boolean;
  text: UiText;
  onOpenChange(open: boolean): void;
  onChoose(language: LanguageCode): void;
  onMore(): void;
}

const EDGE_GAP = 8;

function itemsOf(menu: Element): HTMLElement[] {
  return [...menu.querySelectorAll<HTMLElement>("[role^=menuitem]")];
}

export function LanguagePicker(props: LanguagePickerProps) {
  const { label, target, languages, open, text, onOpenChange, onChoose, onMore } = props;
  const trigger = useRef<HTMLButtonElement>(null);
  const entered = useRef(false);
  const name = text.language(target.value);

  const changeOpen = (next: boolean): void => {
    entered.current = false;
    onOpenChange(next);

    if (!next) trigger.current?.focus();
  };

  const enter = (event: FocusEvent<HTMLElement>): void => {
    if (event.target !== event.currentTarget) return;

    event.preventDefault();

    if (entered.current) return;

    const items = itemsOf(event.currentTarget);

    entered.current = true;
    (items.find((item) => item.ariaChecked === "true") ?? items[0])?.focus();
  };

  const move = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === "Tab") {
      event.preventDefault();
      changeOpen(false);

      return;
    }

    const next = itemAfterKey(event, itemsOf(event.currentTarget));

    if (next === undefined) return;

    event.preventDefault();
    event.stopPropagation();
    next.focus();
  };

  const choose = (code: string): void => {
    const chosen = languages.find(({ value }) => value === code);

    if (chosen !== undefined) onChoose(chosen);
  };

  return (
    <DropdownMenu open={open} onOpenChange={changeOpen} modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          ref={trigger}
          variant="outline"
          size="sm"
          className="min-w-0 shrink"
          aria-label={`${label} ${name}`}
        >
          <span className="truncate">{name}</span>
          <ChevronDownIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        collisionPadding={EDGE_GAP}
        className="max-w-72 data-[state=closed]:hidden"
        aria-label={label}
        aria-labelledby={undefined}
        onFocus={enter}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onKeyDownCapture={move}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          changeOpen(false);
        }}
      >
        <DropdownMenuRadioGroup value={target.value} onValueChange={choose}>
          {languages.map(({ value }) => (
            <DropdownMenuRadioItem key={value} value={value}>
              {text.language(value)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem inset onSelect={onMore}>
          {text.translate("panel.moreLanguages")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
