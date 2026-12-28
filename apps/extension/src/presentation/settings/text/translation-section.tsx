import { CheckIcon, ChevronsUpDownIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { hintIdOf, SettingRow } from "../../shell/form/setting-row";
import { SettingsGroup } from "../../shell/form/settings-group";
import { languageLabel } from "../../shell/i18n/language-label";
import {
  browserLanguage,
  type LanguageOption,
  languageOptions,
  searchLanguages,
} from "../../shell/i18n/languages";
import { t } from "../../shell/i18n/t";
import { useOptions } from "../../shell/options-page/options-context";
import { useSavedChange } from "../../shell/options-page/saved-toast";
import { Button } from "../../shell/ui/components/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "../../shell/ui/components/command";
import { Popover, PopoverContent, PopoverTrigger } from "../../shell/ui/components/popover";
import { PageViewGroup } from "../pages/page-view-group";
import { GlossaryGroup } from "./glossary-group";

const ID = "target-language";

export interface LanguageItemProps {
  option: LanguageOption;
  value: string;
  selected: boolean;
  onChoose(code: string): void;
}

function LanguageItem({ option, value, selected, onChoose }: LanguageItemProps) {
  return (
    <CommandItem value={value} onSelect={() => onChoose(option.code)}>
      <CheckIcon className={selected ? undefined : "invisible"} />
      {option.label}
      {option.native !== option.label && <CommandShortcut>{option.native}</CommandShortcut>}
    </CommandItem>
  );
}

export function TranslationSection() {
  const { loaded, host } = useOptions();
  const { uiLanguage } = host;
  const save = useSavedChange();
  const options = useMemo(() => languageOptions(uiLanguage), [uiLanguage]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const target = loaded.settings.target;
  const browser = browserLanguage(options, uiLanguage);
  const suggested = browser.filter(() => query.trim() === "").toUndefined();
  const browserName = browser.map(({ label }) => label).unwrapOr(uiLanguage);

  const choose = (code: string): void => {
    setOpen(false);
    setQuery("");
    save(
      { kind: "target", target: code },
      t("options.translation.saved", languageLabel(code, uiLanguage)),
    );
  };

  return (
    <>
      <SettingsGroup title={t("options.translation.languageTitle")}>
        <SettingRow
          htmlFor={ID}
          label={t("options.translation.targetLabel")}
          hint={t("options.translation.targetHint", browserName)}
        >
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <Button
                id={ID}
                variant="outline"
                role="combobox"
                aria-expanded={open}
                aria-describedby={hintIdOf(ID)}
                className="justify-between"
              >
                {languageLabel(target, uiLanguage)}
                <ChevronsUpDownIcon />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-(--radix-popover-trigger-width) p-0">
              <Command shouldFilter={false} label={t("options.translation.pick")}>
                <CommandInput
                  value={query}
                  onValueChange={setQuery}
                  placeholder={t("options.translation.search")}
                />
                <CommandList>
                  <CommandEmpty>{t("options.translation.empty")}</CommandEmpty>
                  {suggested && (
                    <CommandGroup heading={t("options.translation.browserGroup")}>
                      <LanguageItem
                        option={suggested}
                        value={`browser:${suggested.code}`}
                        selected={suggested.code === target}
                        onChoose={choose}
                      />
                    </CommandGroup>
                  )}
                  <CommandGroup heading={t("options.translation.allGroup")}>
                    {searchLanguages(options, query).map((option) => (
                      <LanguageItem
                        key={option.code}
                        option={option}
                        value={option.code}
                        selected={option.code === target}
                        onChoose={choose}
                      />
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
        </SettingRow>
      </SettingsGroup>
      <PageViewGroup />
      <GlossaryGroup />
    </>
  );
}
