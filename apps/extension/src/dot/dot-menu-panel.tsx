import { languageName } from "@lambe/translation/domain/language/language-name";
import { EyeOffIcon, PanelTopIcon, RotateCwIcon, SettingsIcon } from "lucide-react";
import { type FocusEvent, type KeyboardEvent, useRef } from "react";
import type { UiText } from "../i18n/ui-text";
import { itemAfterKey } from "../ui/arrow-keys";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/components/dropdown-menu";
import type { MenuActions, MenuState } from "./menu-state";

export interface DotMenuProps {
  anchor: DOMRect;
  side: "left" | "right";
  state: MenuState;
  actions: MenuActions;
  text: UiText;
  choose(run: () => void): void;
  close(): void;
}

const LANGUAGES_ID = "lambe-menu-languages";

const EDGE_GAP = 8;

function menuItems(menu: HTMLElement | null): HTMLElement[] {
  return [...(menu?.querySelectorAll<HTMLElement>("[role^=menuitem]") ?? [])];
}

export function DotMenuPanel(props: DotMenuProps) {
  const { anchor, side, state, actions, text, choose, close } = props;
  const menu = useRef<HTMLDivElement>(null);
  const entered = useRef(false);
  const { left, top, width, height } = anchor;

  const onFocus = (event: FocusEvent): void => {
    if (event.target !== event.currentTarget) return;

    event.preventDefault();

    if (!entered.current) menuItems(menu.current)[0]?.focus();

    entered.current = true;
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === "Tab") {
      event.preventDefault();
      close();

      return;
    }

    const next = itemAfterKey(event, menuItems(menu.current));

    if (next === undefined) return;

    event.preventDefault();
    event.stopPropagation();
    next.focus();
  };

  return (
    <DropdownMenu open modal={false}>
      <DropdownMenuTrigger asChild>
        <span aria-hidden className="fixed" style={{ left, top, width, height }} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        ref={menu}
        side={side}
        align="start"
        sideOffset={EDGE_GAP}
        collisionPadding={EDGE_GAP}
        className="w-64"
        aria-label={text.translate("menu.label")}
        aria-labelledby={undefined}
        onKeyDownCapture={onKeyDown}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          close();
        }}
        onFocus={onFocus}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onContextMenu={(event) => event.preventDefault()}
      >
        {state.untranslated > 0 && (
          <>
            <DropdownMenuItem onSelect={() => choose(actions.retry)}>
              <RotateCwIcon />
              {text.translate("menu.retryUntranslated", `${state.untranslated}`)}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        {state.menusLeftOut && (
          <>
            <DropdownMenuItem onSelect={() => choose(actions.translateMenus)}>
              <PanelTopIcon />
              {text.translate("menu.translateMenus")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuLabel id={LANGUAGES_ID}>
          {text.translate("menu.translateTo")}
        </DropdownMenuLabel>
        <DropdownMenuGroup aria-labelledby={LANGUAGES_ID}>
          {state.languages.map((language) => (
            <DropdownMenuItem
              key={language.value}
              inset
              onSelect={() => choose(() => actions.translateTo(language))}
            >
              {languageName(language.value, [])}
            </DropdownMenuItem>
          ))}
          <DropdownMenuItem inset onSelect={() => choose(actions.chooseLanguage)}>
            {text.translate("menu.moreLanguages")}
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem
          checked={state.siteRule.autoTranslate}
          onSelect={() => choose(actions.autoTranslateSite)}
        >
          {text.translate("menu.autoTranslateSite")}
        </DropdownMenuCheckboxItem>
        <DropdownMenuItem onSelect={() => choose(actions.hideOnSite)}>
          <EyeOffIcon />
          {text.translate("menu.hideOnSite")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => choose(actions.openSettings)}>
          <SettingsIcon />
          {text.translate("menu.settings")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
