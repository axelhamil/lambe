import { CheckIcon, ChevronsUpDownIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { languageLabel } from "../../i18n/language-label";
import { t } from "../../i18n/t";
import { Button } from "../../ui/components/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "../../ui/components/command";
import { Popover, PopoverContent, PopoverTrigger } from "../../ui/components/popover";
import {
  browserLanguage,
  type LanguageOption,
  languageOptions,
  searchLanguages,
} from "../languages";
import { useOptions } from "../options-context";
import { useSavedChange } from "../saved-toast";
import { hintIdOf, SettingRow } from "../setting-row";
import { SettingsGroup } from "../settings-group";
import { GlossaryGroup } from "./glossary-group";
import { PageViewGroup } from "./page-view-group";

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
